import { permissionLabel } from '../lib/permissions';
// Vai trò file: Màn Tài khoản Admin — danh sách admin, phân quyền fine-grained và tạo tài khoản mới.
// Đổi quyền thay toàn bộ danh sách quyền; luôn có hộp thoại xác nhận trước khi ghi.

import { useState } from 'react';
import { KeyRound, Pencil, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_ADMIN, PERMISSION_WILDCARD } from '../lib/permissions';
import type { AdminAccountDto, AdminAccountPageDto, AdminPermissionDto } from '../lib/types';
import { formatDateTime } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge, statusTone } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { Drawer } from '../components/ui/Drawer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useSort } from '../components/ui/useSort';

export function AdminAccountsPage() {
  const { permissions, user, logout } = useAuth();
  const writable = canWrite(permissions, PERMISSION_ADMIN);
  const { notify } = useToast();

  const accounts = useResource<AdminAccountPageDto>(signal => api.get('/admin/accounts', signal), []);
  const catalog = useResource<AdminPermissionDto[]>(signal => api.get('/admin/permissions', signal), []);
  const sort = useSort(accounts.data?.items ?? [], [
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
        title="Tài khoản quản trị"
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
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  {sort.head}
                </tr>
              </thead>
              <tbody>
                {sort.sorted.map(account => (
                  <tr key={account.id}>
                    <td>
                      <p className="font-medium text-ink">{account.displayName}</p>
                      <p className="text-xs text-ink-dim">Tạo {formatDateTime(account.createdAt)}</p>
                    </td>
                    <td className="text-ink-muted">{account.email ?? '—'}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {account.isSuperAdmin ? <Badge tone="gold">Super Admin</Badge> : account.permissions.includes(PERMISSION_WILDCARD) ? (
                          <Badge tone="gold">Toàn quyền</Badge>
                        ) : (
                          account.permissions.map(permission => (
                            <Badge key={permission} tone="info">
                              {permissionLabel(permission)[0]}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td>
                      <Badge tone={statusTone(account.status)}>{account.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}</Badge>
                    </td>
                    <td>
                      {writable && (!account.isSuperAdmin || account.id === user?.userId) && (
                        <div className="-ml-2 flex gap-0.5">
                          <Button variant="secondary" title="Sửa" icon={<Pencil size={16} />} onClick={() => setModifying(account)} />
                          <Button variant="secondary" title="Phân quyền" disabled={account.isSuperAdmin} icon={<ShieldCheck size={16} />} onClick={() => openPermissions(account)} />
                          <Button variant="secondary" title="Đổi mật khẩu" icon={<KeyRound size={16} />} onClick={() => {
                            setReason(''); setNewPassword(''); setConfirmPassword(''); setPasswordTarget(account);
                          }} />
                          <Button variant="danger" icon={<Trash2 size={16} />} disabled={account.isSuperAdmin || account.id === user?.userId}
                            title={account.id === user?.userId ? 'Bạn không thể xóa tài khoản mình đang dùng' : 'Xóa tài khoản'}
                            onClick={() => { setReason(''); setDeleteTarget(account); }} />
                        </div>
                      )}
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
          catalog={catalog.data ?? []}
          onClose={() => { setCreating(false); setModifying(null); }}
          onSaved={(updated) => {
            accounts.reload();
            if (modifying && modifying.id === user?.userId && updated &&
              (modifying.email?.toLowerCase() !== updated.email?.toLowerCase() || modifying.status !== updated.status)) logout();
          }}
        />
      )}

      <ConfirmDialog open={passwordTarget !== null} title={`Đổi mật khẩu — ${passwordTarget?.displayName ?? ''}`}
        description="Sau khi lưu, tài khoản phải đăng nhập lại bằng mật khẩu mới trên các thiết bị."
        confirmLabel="Đổi mật khẩu" loading={busy} onConfirm={setPassword}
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
      <ConfirmDialog open={deleteTarget !== null} title={`Xóa tài khoản — ${deleteTarget?.displayName ?? ''}`}
        description="Tài khoản sẽ biến mất khỏi danh sách và không thể đăng nhập. Nhật ký thao tác vẫn được giữ lại. Bạn không thể khôi phục tài khoản từ trang này."
        confirmLabel="Xóa tài khoản" loading={busy} onConfirm={deleteAccount} onCancel={() => { if (!busy) setDeleteTarget(null); }}>
        <Field label="Lý do xóa" required>
          {props => <input {...props} className="input" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />}
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={editing !== null}
        title={`Phân quyền — ${editing?.displayName ?? ''}`}
        description="Đánh dấu tất cả quyền cần giữ hoặc cấp thêm. Khi lưu, tài khoản sẽ mất ngay các quyền không được chọn."
        confirmLabel="Lưu quyền"
        tone="danger"
        loading={busy}
        onCancel={() => setEditing(null)}
        onConfirm={savePermissions}
      >
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={wildcard} onChange={event => setWildcard(event.target.checked)} />
            Toàn quyền (trừ quyền riêng của Super Admin)
          </label>
          {!wildcard && (
            <div className="space-y-1.5">
              {(catalog.data ?? []).map(permission => (
                <label key={permission.key} className="flex items-start gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={selected.includes(permission.key)}
                    onChange={event =>
                      setSelected(current =>
                        event.target.checked ? [...current, permission.key] : current.filter(item => item !== permission.key)
                      )
                    }
                  />
                  <span>
                    <span className="font-semibold text-sm text-gold-400">{permissionLabel(permission.key)[0]}</span>
                    <span className="block text-xs text-ink-muted">{permissionLabel(permission.key)[1]}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <p className="text-xs text-ink-dim">
            Hệ thống ghi lại mọi thay đổi quyền trong nhật ký quản trị.
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

// CreateAccountForm: Tạo tài khoản admin mới. Mật khẩu phải đạt luật Identity — server trả lỗi nếu không.
function CreateAccountForm({
  account,
  catalog,
  onClose,
  onSaved
}: {
  account: AdminAccountDto | null;
  catalog: AdminPermissionDto[];
  onClose: () => void;
  onSaved: (updated?: AdminAccountDto) => void;
}) {
  const { notify } = useToast();
  const [email, setEmail] = useState(account?.email ?? '');
  const [displayName, setDisplayName] = useState(account?.displayName ?? '');
  const { user } = useAuth();
  const [status, setStatus] = useState(account?.status ?? 'active');
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [wildcard, setWildcard] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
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
      title={account ? 'Sửa tài khoản quản trị' : 'Tạo tài khoản quản trị'}
      subtitle={account ? 'Sau khi đổi email hoặc trạng thái tài khoản, quản trị viên cần đăng nhập lại.' : 'Mật khẩu cần ít nhất 8 ký tự, có chữ hoa, chữ thường và chữ số.'}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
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

        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={wildcard} onChange={event => setWildcard(event.target.checked)} />
          Toàn quyền (trừ quyền riêng của Super Admin)
        </label>
        {!wildcard && (
          <div className="space-y-1.5">
            {catalog.map(permission => (
              <label key={permission.key} className="flex items-start gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={selected.includes(permission.key)}
                  onChange={event =>
                    setSelected(current =>
                      event.target.checked ? [...current, permission.key] : current.filter(item => item !== permission.key)
                    )
                  }
                />
                <span>
                  <span className="font-semibold text-sm text-gold-400">{permissionLabel(permission.key)[0]}</span>
                  <span className="block text-xs text-ink-muted">{permissionLabel(permission.key)[1]}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        </>}
      </form>
    </Drawer>
  );
}
