import { Link, useSearchParams } from 'react-router-dom';
import { searchText } from '../lib/adminOperations';
import { permissionLabel } from '../lib/permissions';
// Vai trò file: Màn Tài khoản Admin — danh sách admin, phân quyền fine-grained và tạo tài khoản mới.
// Đổi quyền thay toàn bộ danh sách quyền; luôn có hộp thoại xác nhận trước khi ghi.

import { useId, useRef, useState, type ReactNode } from 'react';
import { Ellipsis, History, KeyRound, Lock, LockOpen, Pencil, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import {
  canWrite, hasPermission, PERMISSION_ADMIN, PERMISSION_ANALYTICS, PERMISSION_AUDIT, PERMISSION_GIFTCODE, PERMISSION_HERO,
  PERMISSION_PLAYER, PERMISSION_READ, PERMISSION_RULESET, PERMISSION_SHOP, PERMISSION_WILDCARD
} from '../lib/permissions';
import type { AdminAccountDto, AdminAccountPageDto, AdminPermissionDto } from '../lib/types';
import { formatDateTime } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge, statusTone } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { missingFields, missingMessage } from '../lib/missingFields';
import { Drawer } from '../components/ui/Drawer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useSort } from '../components/ui/useSort';

// Hai quyền đầu và "+N"; rê chuột hoặc bấm "+N" để xem đủ. Popover nằm trên cùng nên không bị khung bảng cắt.
function PermissionBadges({ name, labels }: { name: string; labels: string[] }) {
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const open = () => {
    if (!button.current || !list.current || list.current.matches(':popover-open')) return;
    list.current.showPopover();
    const anchor = button.current.getBoundingClientRect();
    const { offsetHeight: height, offsetWidth: width } = list.current;
    list.current.style.top = `${anchor.bottom + height > window.innerHeight ? anchor.top - height : anchor.bottom}px`;
    list.current.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))}px`;
  };
  return <>
    {labels.slice(0, 2).map(label => <Badge key={label} tone="info">{label}</Badge>)}
    {labels.length > 2 && (
      <span onPointerEnter={event => { if (event.pointerType === 'mouse') open(); }}
        onPointerLeave={event => { if (event.pointerType === 'mouse') list.current?.hidePopover(); }}>
        <button ref={button} type="button" className="rounded-full" aria-label={`Xem đủ ${labels.length} quyền của ${name}`} onClick={open}>
          <Badge className="hover:border-border-strong hover:text-ink">+{labels.length - 2} quyền khác</Badge>
        </button>
        <div ref={list} popover="auto" className="motion-menu fixed inset-auto m-0 min-w-40 rounded-card border border-border bg-panel p-1 text-sm text-ink shadow-[0_8px_24px_rgb(0_0_0/16%)]">
          <ul>{labels.map(label => <li key={label} className="px-2.5 py-1.5">{label}</li>)}</ul>
        </div>
      </span>
    )}
  </>;
}

const menuItem = 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50';

// Menu "⋯" của một dòng. Popover nổi trên bảng; cuộn trang thì đóng để menu không nằm lệch sang dòng khác.
function RowMenu({ name, children }: { name: string; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={button} type="button" popoverTarget={id} className="btn btn-secondary" title="Thao tác khác" aria-label={`Thao tác khác với ${name}`}><Ellipsis size={16} /></button>
    <div id={id} popover="auto" onClick={event => event.currentTarget.hidePopover()}
      onBeforeToggle={event => {
        if (event.newState !== 'open' || !button.current) return;
        const menu = event.currentTarget;
        const anchor = button.current.getBoundingClientRect();
        const up = anchor.bottom + 190 > window.innerHeight;
        menu.style.right = `${Math.max(8, document.documentElement.clientWidth - anchor.right)}px`;
        menu.style.top = up ? 'auto' : `${anchor.bottom}px`;
        menu.style.bottom = up ? `${window.innerHeight - anchor.top}px` : 'auto';
        window.addEventListener('scroll', () => menu.hidePopover(), { capture: true, once: true });
      }}
      className="motion-menu fixed inset-auto m-0 min-w-48 rounded-card border border-border bg-panel p-1 text-sm text-ink shadow-[0_8px_24px_rgb(0_0_0/16%)]">
      {children}
    </div>
  </>;
}

export function AdminAccountsPage() {
  const { permissions, user, logout } = useAuth();
  const writable = canWrite(permissions, PERMISSION_ADMIN);
  const { notify } = useToast();

  const accounts = useResource<AdminAccountPageDto>(signal => api.get('/admin/accounts', signal), []);
  const catalog = useResource<AdminPermissionDto[]>(signal => api.get('/admin/permissions', signal), []);
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('account') ?? '');
  const audit = hasPermission(permissions, PERMISSION_AUDIT);
  const filtered = (accounts.data?.items ?? []).filter(a =>
    !query || a.id === query || searchText([a.displayName, a.email].join(' ')).includes(searchText(query))
  );
  const sort = useSort(filtered, [
    ['Tài khoản', account => account.displayName],
    ['Email', account => account.email ?? null],
    ['Quyền', account => account.isSuperAdmin ? 1000 : account.permissions.includes(PERMISSION_WILDCARD) ? 999 : account.permissions.length],
    ['Trạng thái', account => account.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'],
    ['Thao tác']
  ]);

  const [editing, setEditing] = useState<AdminAccountDto | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [wildcard, setWildcard] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toggleStatus, setToggleStatus] = useState(false);
  const [modifying, setModifying] = useState<AdminAccountDto | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordTarget, setPasswordTarget] = useState<AdminAccountDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminAccountDto | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [reason, setReason] = useState('');

  const setPassword = async () => {
    if (!passwordTarget) return;
    if (passwordTarget.isSuperAdmin && !currentPassword) { notify('Nhập mật khẩu hiện tại.', 'danger'); return; }
    if (!newPassword || newPassword !== confirmPassword || !reason.trim()) {
      notify('Nhập lý do đổi mật khẩu và nhập mật khẩu mới giống nhau ở cả hai ô.', 'danger'); return;
    }
    setBusy(true);
    try {
      await api.put(`/admin/accounts/${passwordTarget.id}/password`, { newPassword, currentPassword: passwordTarget.isSuperAdmin ? currentPassword : undefined, reason: reason.trim() });
      notify('Đã đổi mật khẩu. Các phiên đăng nhập cũ không còn sử dụng được.');
      setPasswordTarget(null); setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      if (passwordTarget.id === user?.userId) logout();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không đổi được mật khẩu.', 'danger');
    } finally { setBusy(false); }
  };

  const deleteAccount = async () => {
    if (!deleteTarget || deleteTarget.id === user?.userId) return;
    if (!reason.trim()) { notify('Nhập lý do xóa tài khoản.', 'danger'); return; }
    setBusy(true);
    try {
      await api.delete(`/admin/accounts/${deleteTarget.id}?reason=${encodeURIComponent(reason.trim())}`);
      notify(`Đã xóa tài khoản ${deleteTarget.displayName}.`);
      setDeleteTarget(null); accounts.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không xóa được tài khoản.', 'danger');
    } finally { setBusy(false); }
  };

  const openPermissions = (account: AdminAccountDto) => {
    setEditing(account);
    setWildcard(account.permissions.includes(PERMISSION_WILDCARD));
    setSelected(account.permissions.filter(item => item !== PERMISSION_WILDCARD));
  };

  const names = (keys: string[]) => keys.map(key => permissionLabel(key)[0]).join(', ');
  const before = editing?.permissions ?? [];
  const hadWildcard = before.includes(PERMISSION_WILDCARD);
  const added = wildcard ? (hadWildcard ? [] : [PERMISSION_WILDCARD]) : selected.filter(key => !before.includes(key));
  const removed = wildcard ? [] : before.filter(key => !selected.includes(key));
  const changes = [
    added.length > 0 && <p key="added">Thêm: <span className="font-medium text-ink">{names(added)}</span></p>,
    removed.length > 0 && <p key="removed">Thu hồi: <span className="font-medium text-danger">{names(removed)}</span></p>
  ].filter(Boolean);

  const savePermissions = async () => {
    if (!editing) return;
    if (editing.id === user?.userId && !wildcard && !selected.includes(PERMISSION_ADMIN)) {
      notify('Không thể tự bỏ quyền quản lý tài khoản quản trị.', 'danger');
      return;
    }
    if (!wildcard && selected.length === 0) {
      notify('Chọn ít nhất một quyền hoặc chọn “Toàn quyền”.', 'danger');
      return;
    }
    setBusy(true);
    try {
      await api.put(`/admin/accounts/${editing.id}/permissions`, {
        permissions: wildcard ? [PERMISSION_WILDCARD] : selected
      });
      notify(`Đã cập nhật quyền của ${editing.displayName}.`);
      setEditing(null);
      accounts.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không đổi được quyền.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title="Danh sách tài khoản"
        filters={<input type="search" className="input max-w-md" aria-label="Tìm tài khoản" placeholder="Tìm theo tên hoặc email" value={query} onChange={e => setQuery(e.target.value)} />}
        actions={
          writable && (
            <Button variant="primary" icon={<UserPlus size={16} />} onClick={() => setCreating(true)}>
              Tạo tài khoản
            </Button>
          )
        }
      >
        {accounts.error ? (
          <ErrorState error={accounts.error} onRetry={accounts.reload} />
        ) : accounts.loading ? (
          <TableSkeleton rows={4} columns={4} />
        ) : !accounts.data || accounts.data.items.length === 0 ? (
          <EmptyState title="Chưa có tài khoản quản trị nào" />
        ) : !filtered.length ? (
          <EmptyState title="Không tìm thấy tài khoản phù hợp" />
        ) : (
          <div className="table-scroll max-h-[68vh] [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10">
            <table className="data-table">
              <thead>
                <tr>
                  {sort.head}
                </tr>
              </thead>
              <tbody>
                {sort.sorted.map(account => (
                  <tr key={account.id}>
                    <td className="whitespace-nowrap">
                      <p className="font-medium text-ink">{account.displayName}</p>
                      <p className="text-xs text-ink-dim">Tạo {formatDateTime(account.createdAt)}</p>
                    </td>
                    <td className="text-ink-muted">{account.email ?? '—'}</td>
                    <td>
                      <div className="flex gap-1.5">
                        {account.isSuperAdmin ? <Badge tone="gold">Super Admin</Badge> : account.permissions.includes(PERMISSION_WILDCARD) ? (
                          <Badge tone="gold">Toàn quyền</Badge>
                        ) : (
                          <PermissionBadges name={account.displayName} labels={account.permissions.map(key => permissionLabel(key)[0])} />
                        )}
                      </div>
                    </td>
                    <td>
                      <Badge tone={statusTone(account.status)}>{account.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}</Badge>
                    </td>
                    <td>
                      {writable && (!account.isSuperAdmin || account.id === user?.userId) ? (
                        <div className="-ml-2 flex gap-0.5">
                          <Button variant="secondary" title="Chỉnh sửa" icon={<Pencil size={16} />} onClick={() => setModifying(account)} />
                          <Button variant="secondary" title="Phân quyền" disabled={account.isSuperAdmin} icon={<ShieldCheck size={16} />} onClick={() => openPermissions(account)} />
                          <RowMenu name={account.displayName}>
                            <button type="button" className={menuItem} onClick={() => {
                              setReason(''); setNewPassword(''); setConfirmPassword(''); setPasswordTarget(account);
                            }}><KeyRound size={16} /> Đổi mật khẩu</button>
                            {audit && <Link className={menuItem} to={'/audit?actor=' + account.id}><History size={16} /> Xem nhật ký</Link>}
                            {!account.isSuperAdmin && account.id !== user?.userId && (
                              <button type="button" className={menuItem} onClick={() => { setToggleStatus(true); setModifying(account); }}>
                                {account.status === 'active' ? <><Lock size={16} /> Khóa tài khoản</> : <><LockOpen size={16} /> Mở khóa tài khoản</>}
                              </button>
                            )}
                            <hr className="my-1 border-border" />
                            <button type="button" className={menuItem + ' text-danger'} disabled={account.isSuperAdmin || account.id === user?.userId}
                              title={account.id === user?.userId ? 'Bạn không thể xóa tài khoản mình đang dùng' : undefined}
                              onClick={() => { setReason(''); setDeleteTarget(account); }}><Trash2 size={16} /> Xóa tài khoản</button>
                          </RowMenu>
                        </div>
                      ) : audit ? <div className="-ml-2 flex"><Link className="btn btn-ghost" title="Xem nhật ký" aria-label="Xem nhật ký" to={'/audit?actor=' + account.id}><History size={16} /></Link></div> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {(creating || modifying) && (
        <CreateAccountForm
          account={modifying}
          toggleStatus={toggleStatus}
          catalog={catalog.data ?? []}
          onClose={() => { setCreating(false); setModifying(null); setToggleStatus(false); }}
          onSaved={(updated) => {
            accounts.reload();
            if (modifying && modifying.id === user?.userId && updated &&
              (modifying.email?.toLowerCase() !== updated.email?.toLowerCase() || modifying.status !== updated.status)) logout();
          }}
        />
      )}

      <ConfirmDialog open={passwordTarget !== null} dirty={!!(currentPassword || newPassword || confirmPassword || reason)} title={`Đổi mật khẩu — ${passwordTarget?.displayName ?? ''}`}
        description="Sau khi lưu, tài khoản phải đăng nhập lại bằng mật khẩu mới trên các thiết bị."
        confirmLabel="Đổi mật khẩu" tone="primary" form loading={busy} onConfirm={setPassword}
        onCancel={() => { if (!busy) { setPasswordTarget(null); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); } }}>
        <div className="space-y-4">
          {passwordTarget?.isSuperAdmin && <Field label="Mật khẩu hiện tại" required>
            {props => <input {...props} className="input" type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />}
          </Field>}
          <Field label="Mật khẩu mới" required hint="Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số.">
            {props => <input {...props} className="input" type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />}
          </Field>
          <Field label="Xác nhận mật khẩu" required>
            {props => <input {...props} className="input" type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />}
          </Field>
          <Field label="Lý do" required>
            {props => <input {...props} className="input" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />}
          </Field>
        </div>
      </ConfirmDialog>
      <ConfirmDialog open={deleteTarget !== null} dirty={!!reason} title={`Xóa tài khoản — ${deleteTarget?.displayName ?? ''}`}
        description="Tài khoản sẽ biến mất khỏi danh sách và không thể đăng nhập. Nhật ký thao tác vẫn được giữ lại. Bạn không thể khôi phục tài khoản từ trang này."
        confirmLabel="Xóa tài khoản" loading={busy} onConfirm={deleteAccount} onCancel={() => { if (!busy) setDeleteTarget(null); }}>
        <Field label="Lý do xóa" required>
          {props => <input {...props} className="input" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />}
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={editing !== null}
        dirty={changes.length > 0}
        title={`Phân quyền — ${editing?.displayName ?? ''}`}
        note={changes.length ? changes : 'Chưa có thay đổi'}
        confirmDisabled={!changes.length}
        confirmLabel="Lưu quyền"
        tone="primary"
        form
        loading={busy}
        onCancel={() => setEditing(null)}
        onConfirm={savePermissions}
      >
        <PermissionPicker catalog={catalog.data ?? []} wildcard={wildcard} onWildcard={setWildcard} selected={selected} onSelected={setSelected} />
      </ConfirmDialog>
    </div>
  );
}

const permissionGroups: [string, string[]][] = [
  ['Nội dung game', [PERMISSION_HERO, PERMISSION_SHOP, PERMISSION_RULESET]],
  ['Người chơi', [PERMISSION_PLAYER, PERMISSION_GIFTCODE]],
  ['Theo dõi', [PERMISSION_READ, PERMISSION_ANALYTICS, PERMISSION_AUDIT]],
  ['Hệ thống', [PERMISSION_ADMIN]]
];

// PermissionPicker: danh sách quyền theo nhóm, dùng chung cho popup Phân quyền và form tạo tài khoản.
function PermissionPicker({ catalog, wildcard, onWildcard, selected, onSelected }: {
  catalog: AdminPermissionDto[];
  wildcard: boolean;
  onWildcard: (value: boolean) => void;
  selected: string[];
  onSelected: (value: string[]) => void;
}) {
  const keys = catalog.map(item => item.key);
  // Quyền backend mới thêm mà giao diện chưa biết vẫn phải hiện để cấp hoặc thu hồi được.
  const unknown = keys.filter(key => !permissionGroups.some(([, group]) => group.includes(key)));
  const groups = [...permissionGroups, ['Khác', unknown] as const]
    .map(([title, group]) => [title, group.filter(key => keys.includes(key))] as const)
    .filter(([, group]) => group.length > 0);

  const row = (key: string, checked: boolean, onChange: (checked: boolean) => void, disabled = false) => (
    <label key={key} className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-surface-2'}`}>
      <input type="checkbox" className="size-4 shrink-0 accent-gold-500" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
      <span className="min-w-0 grow">
        <span className="block text-sm font-medium text-ink">{permissionLabel(key)[0]}</span>
        <span className="block text-xs text-ink-muted">{permissionLabel(key)[1]}</span>
      </span>
      {(key === PERMISSION_WILDCARD || key === PERMISSION_ADMIN) && <Badge tone="gold">Quyền cao</Badge>}
    </label>
  );
  return (
    <div role="group" aria-label="Quyền" className="space-y-3">
      <div className="overflow-hidden rounded-card border border-border">{row(PERMISSION_WILDCARD, wildcard, onWildcard)}</div>
      <div className="divide-y divide-border/60 overflow-hidden rounded-card border border-border">
        {groups.map(([title, group]) => (
          <div key={title} role="group" aria-label={title}>
            <p className="bg-surface-2 px-4 py-1.5 text-xs font-semibold text-ink-muted" aria-hidden>{title}</p>
            {group.map(key => row(key, wildcard || selected.includes(key),
              checked => onSelected(checked ? [...selected, key] : selected.filter(item => item !== key)), wildcard))}
          </div>
        ))}
      </div>
    </div>
  );
}

// CreateAccountForm: Tạo tài khoản admin mới. Mật khẩu phải đạt luật Identity — server trả lỗi nếu không.
function CreateAccountForm({
  toggleStatus,
  account,
  catalog,
  onClose,
  onSaved
}: {
  toggleStatus: boolean;
  account: AdminAccountDto | null;
  catalog: AdminPermissionDto[];
  onClose: () => void;
  onSaved: (updated?: AdminAccountDto) => void;
}) {
  const { notify } = useToast();
  const [email, setEmail] = useState(account?.email ?? '');
  const [displayName, setDisplayName] = useState(account?.displayName ?? '');
  const { user } = useAuth();
  const [status, setStatus] = useState(toggleStatus ? (account?.status === 'active' ? 'disabled' : 'active') : (account?.status ?? 'active'));
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [wildcard, setWildcard] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (missingFields()) { notify(missingMessage, 'danger'); return; }
    if (!email.trim() || !email.includes('@')) {
      notify('Email không hợp lệ.', 'danger');
      return;
    }
    if (displayName.trim().length === 0) {
      notify('Nhập tên hiển thị.', 'danger');
      return;
    }
    if (!account && password.length === 0) {
      notify('Nhập mật khẩu.', 'danger');
      return;
    }
    if (!account && !wildcard && selected.length === 0) {
      notify('Chọn ít nhất một quyền hoặc chọn “Toàn quyền”.', 'danger');
      return;
    }
    setSaving(true);
    try {
      if (account) {
        if (account.isSuperAdmin && !password) { notify('Nhập mật khẩu hiện tại.', 'danger'); return; }
        if (!reason.trim()) { notify('Nhập lý do cập nhật.', 'danger'); return; }
        const updated = await api.put<AdminAccountDto>(`/admin/accounts/${account.id}`, {
          email: email.trim(), displayName: displayName.trim(), status, currentPassword: account.isSuperAdmin ? password : undefined, reason: reason.trim()
        });
        notify('Đã cập nhật tài khoản.'); onSaved(updated); onClose(); return;
      }
      await api.post('/admin/accounts', {
        email: email.trim(),
        displayName: displayName.trim(),
        password,
        permissions: wildcard ? [PERMISSION_WILDCARD] : selected
      });
      notify(`Đã tạo tài khoản quản trị ${displayName.trim()}.`);
      onSaved();
      onClose();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không tạo được tài khoản quản trị.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      guard
      dirty={!!(email !== (account?.email ?? '') || displayName !== (account?.displayName ?? '')
        || status !== (account?.status ?? 'active') || password || reason || wildcard || selected.length)}
      busy={saving}
      title={account ? 'Sửa tài khoản quản trị' : 'Tạo tài khoản quản trị'}
      subtitle={account ? 'Sau khi đổi email hoặc trạng thái tài khoản, quản trị viên cần đăng nhập lại.' : 'Mật khẩu cần ít nhất 8 ký tự, có chữ hoa, chữ thường và chữ số.'}
      onClose={onClose}
      footer={requestClose =>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={requestClose} disabled={saving}>
            Hủy
          </Button>
          <Button variant="primary" icon={<UserPlus size={15} />} onClick={submit} loading={saving}>
            {account ? 'Lưu thay đổi' : 'Tạo tài khoản'}
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Email" required>
          {props => <input {...props} type="email" className="input" value={email} onChange={event => setEmail(event.target.value)} />}
        </Field>
        <Field label="Tên hiển thị" required>
          {props => <input {...props} className="input" maxLength={80} value={displayName} onChange={event => setDisplayName(event.target.value)} />}
        </Field>
        {account ? <>
          {account.isSuperAdmin && <Field label="Mật khẩu hiện tại" required>
            {props => <input {...props} type="password" autoComplete="current-password" className="input" value={password} onChange={e => setPassword(e.target.value)} />}
          </Field>}
          <Field label="Trạng thái" required>
            {props => <select {...props} className="input" disabled={account.id === user?.userId} value={status} onChange={e => setStatus(e.target.value)}>
              <option value="active">Đang hoạt động</option><option value="disabled">Đã khóa</option>
            </select>}
          </Field>
          <Field label="Lý do cập nhật" required>
            {props => <input {...props} className="input" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />}
          </Field>
        </> : <>
        <Field label="Mật khẩu" required hint="Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số.">
          {props => <input {...props} type="password" autoComplete="new-password" className="input" value={password} onChange={event => setPassword(event.target.value)} />}
        </Field>

        <PermissionPicker catalog={catalog} wildcard={wildcard} onWildcard={setWildcard} selected={selected} onSelected={setSelected} />
        </>}
      </form>
    </Drawer>
  );
}
