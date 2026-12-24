import { classLabel } from '../lib/classLabel';
import { IntegerInput } from '../components/ui/IntegerInput';
// Vai trò file: Màn Gift Code — danh sách mã, tạo mã mới, bật/tắt, sửa hạn dùng và lịch sử quy đổi.
// Mã để trống thì backend tự sinh 12 ký tự; mọi thao tác ghi đều cần `reason`.

import { useCallback, useEffect, useState } from 'react';
import { Copy, Gift, Plus, RefreshCw, Search, Ticket } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { usePagedResource, useResource } from '../lib/useResource';
import { optionalLimit, positiveInteger, giftState, rewardSummary } from '../lib/giftCodes';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_GIFTCODE } from '../lib/permissions';
import type {
  AdminGiftCodeDto,
  AdminGiftCodePageDto,
  AdminGiftCodeRedemptionDto,
  AdminHeroPageDto, GiftCodePlayerDto, GiftCodePlayerPageDto
} from '../lib/types';
import { vietnamDateTimeInput, vietnamDateTimeIso, formatCoin, formatDateTime, formatNumber } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { Drawer } from '../components/ui/Drawer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';

interface Filters {
  query: string;
  active: '' | 'true' | 'false';
}

const emptyFilters: Filters = { query: '', active: '' };



export function GiftCodesPage() {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_GIFTCODE);
  const { notify } = useToast();

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);

  const [creating, setCreating] = useState(false);
  const [toggling, setToggling] = useState<AdminGiftCodeDto | null>(null);
  const [reason, setReason] = useState('');
  const [editingLimits, setEditingLimits] = useState<AdminGiftCodeDto | null>(null);
  const [maxRedemptions, setMaxRedemptions] = useState('0');
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [editNoExpiry, setEditNoExpiry] = useState(true);
  const [busy, setBusy] = useState(false);

  const [redemptionsFor, setRedemptionsFor] = useState<AdminGiftCodeDto | null>(null);

  const load = useCallback(
    (cursor: string | null, signal: AbortSignal) =>
      api.get<AdminGiftCodePageDto>(
        `/admin/gift-codes${buildQuery({
          query: applied.query,
          active: applied.active === '' ? undefined : applied.active,
          cursor: cursor ?? undefined,
          limit: 50
        })}`,
        signal
      ),
    [applied]
  );

  const codes = usePagedResource(load, [applied]);

  const toggleActive = async () => {
    if (!toggling) return;
    if (reason.trim().length === 0) {
      notify('Nhập lý do cập nhật trạng thái mã quà tặng.', 'danger');
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/admin/gift-codes/${toggling.id}`, { isActive: !toggling.isActive, reason: reason.trim() });
      notify(`Đã ${toggling.isActive ? 'ngừng sử dụng' : 'kích hoạt'} mã quà tặng ${toggling.code}.`);
      setToggling(null);
      setReason('');
      codes.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không thể cập nhật trạng thái mã quà tặng.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const saveLimits = async () => {
    if (!editingLimits) return;
    try {
      const max = editingLimits.usageMode === 'single_use' ? 1 : optionalLimit(maxRedemptions);
      if (!editNoExpiry && !editExpiresAt) throw new Error('Hãy chọn thời điểm hết hạn.');
      if (!reason.trim()) throw new Error('Hãy ghi lý do chỉnh sửa.');
      setBusy(true);
      await api.patch(`/admin/gift-codes/${editingLimits.id}`, {
        maxRedemptions: max, clearMaxRedemptions: max === null, maxPerPlayer: 1,
        expiresAt: editNoExpiry ? null : vietnamDateTimeIso(editExpiresAt), clearExpiry: editNoExpiry,
        reason: reason.trim()
      });
      notify(`Đã cập nhật mã ${editingLimits.code}.`); setEditingLimits(null); setReason(''); codes.reload();
    } catch (e) { notify(e instanceof Error ? e.message : 'Không sửa được mã.', 'danger'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex items-center gap-2">
            <Gift size={18} className="text-gold-500" />
            Danh sách mã quà tặng
          </span>
        }
        description={`${formatNumber(codes.total)} mã. Bấm “Lịch sử” để xem ai đã nhận quà. Khi tạo mã mới, để trống ô mã để hệ thống tạo mã gồm 12 ký tự.`}
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={codes.reload}>
              Làm mới
            </Button>
            {writable && (
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
                Tạo mã quà tặng
              </Button>
            )}
          </>
        }
      >
        <form
          className="mb-4 grid gap-3 sm:grid-cols-3"
          onSubmit={event => {
            event.preventDefault();
            setApplied(filters);
          }}
        >
          <div>
            <label className="field-label" htmlFor="gift-search">
              Tìm kiếm
            </label>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                id="gift-search"
                className="input pl-8 font-mono"
                placeholder="Mã quà tặng"
                value={filters.query}
                onChange={event => setFilters(current => ({ ...current, query: event.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="gift-active">
              Trạng thái kích hoạt
            </label>
            <select
              id="gift-active"
              className="input"
              value={filters.active}
              onChange={event => setFilters(current => ({ ...current, active: event.target.value as Filters['active'] }))}
            >
              <option value="">Tất cả</option>
              <option value="true">Đã kích hoạt</option>
              <option value="false">Đã ngừng sử dụng</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" className="flex-1">
              Lọc
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFilters(emptyFilters);
                setApplied(emptyFilters);
              }}
            >
              Xóa bộ lọc
            </Button>
          </div>
        </form>

        {codes.error ? (
          <ErrorState error={codes.error} onRetry={codes.reload} />
        ) : codes.loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : codes.items.length === 0 ? (
          <EmptyState
            title="Chưa có mã quà tặng nào"
            description="Tạo mã đầu tiên để phát thưởng cho người chơi."
            action={
              writable ? (
                <Button variant="secondary" icon={<Plus size={15} />} onClick={() => setCreating(true)}>
                  Tạo mã quà tặng
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Phần thưởng</th>
                    <th scope="col" className="text-right whitespace-nowrap">Lượt nhận quà</th>
                    <th>Người nhận / Cách dùng</th>
                    <th>Hạn dùng</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {codes.items.map(code => (
                    <tr key={code.id}>
                      <td className="font-mono text-ink">{code.code}</td>
                      <td className="text-ink-muted">
                        {rewardSummary(code)}
                      </td>
                      <td className="text-right tabular-nums text-ink">
                        {formatNumber(code.redemptionCount)}/{code.maxRedemptions === null ? 'Không giới hạn' : formatNumber(code.maxRedemptions)}
                      </td>
                      <td className="text-sm text-ink-muted"><p>{code.audience === 'selected' ? `${code.recipients?.length ?? 0} tài khoản được chọn` : 'Tất cả người chơi'}</p><small>{code.usageMode === 'single_use' ? 'Chỉ một tài khoản được nhận' : 'Mỗi tài khoản một lần'}</small></td>
                      <td className="whitespace-nowrap text-ink-muted">
                        {code.expiresAt ? formatDateTime(code.expiresAt) : 'Không hết hạn'}
                      </td>
                      <td>
                        <Badge tone={giftState(code) === 'Đang có hiệu lực' ? 'ok' : code.isActive ? 'warn' : 'neutral'}>
                          {giftState(code)}
                        </Badge>
                      </td>
                      <td className="text-right">
                        <div className="flex flex-wrap justify-end gap-1.5 whitespace-nowrap">
                          <Button variant="ghost" onClick={() => setRedemptionsFor(code)}>
                            Lịch sử
                          </Button>
                          {writable && (
                            <>
                              <Button
                                variant="secondary"
                                onClick={() => {
                                  setEditingLimits(code);
                                  setMaxRedemptions(code.maxRedemptions === null ? '' : String(code.maxRedemptions));
                                  setEditExpiresAt(vietnamDateTimeInput(code.expiresAt)); setEditNoExpiry(code.expiresAt === null);
                                  setReason('');
                                }}
                              >
                                Hạn dùng
                              </Button>
                              <Button variant={code.isActive ? 'danger' : 'secondary'} onClick={() => setToggling(code)}>
                                {code.isActive ? 'Ngừng sử dụng' : 'Kích hoạt'}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {codes.nextCursor && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={codes.loadMore} loading={codes.loadingMore}>
                  Tải thêm
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      {creating && <GiftCodeForm onClose={() => setCreating(false)} onSaved={() => codes.reload()} />}

      {redemptionsFor && (
        <RedemptionsDrawer code={redemptionsFor} onClose={() => setRedemptionsFor(null)} />
      )}

      <ConfirmDialog
        open={toggling !== null}
        title={toggling?.isActive ? `Ngừng sử dụng mã quà tặng ${toggling?.code ?? ''}` : `Kích hoạt mã quà tặng ${toggling?.code ?? ''}`}
        description={toggling?.isActive ? "Sau khi bạn tắt mã, người chơi không thể dùng mã này để nhận quà." : "Người chơi có thể nhận quà nếu mã đã đến ngày bắt đầu, chưa hết hạn và còn lượt nhận."}
        confirmLabel={toggling?.isActive ? 'Ngừng sử dụng mã quà tặng' : 'Kích hoạt mã quà tặng'}
        tone={toggling?.isActive ? 'danger' : 'primary'}
        loading={busy}
        onCancel={() => setToggling(null)}
        onConfirm={toggleActive}
      >
        <label className="field-label" htmlFor="gift-toggle-reason">
          Lý do <span className="text-danger">*</span>
        </label>
        <textarea
          id="gift-toggle-reason"
          className="input min-h-20"
          value={reason}
          onChange={event => setReason(event.target.value)}
          placeholder="Ví dụ: tạm dừng vì nhập sai số xu thưởng"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={editingLimits !== null}
        title={`Hạn dùng — ${editingLimits?.code ?? ''}`}
        description="Bạn có thể sửa hạn dùng và tổng số lượt nhận. Phần thưởng và danh sách người được nhận sẽ giữ nguyên."
        confirmLabel="Lưu"
        tone="primary"
        loading={busy}
        onCancel={() => setEditingLimits(null)}
        onConfirm={saveLimits}
      >
        <div className="space-y-3">
          <p className="text-sm text-ink-muted">{editingLimits?.usageMode === 'single_use' ? 'Mã hết lượt ngay khi một tài khoản nhận quà thành công.' : 'Mỗi tài khoản nhận tối đa một lần.'}</p>
          {editingLimits?.usageMode !== 'single_use' && <Field label="Tổng lượt nhận tối đa" hint="Để trống nếu không giới hạn số lượt nhận.">
            {p => <IntegerInput {...p} className="input" value={maxRedemptions} onValueChange={nextValue => setMaxRedemptions(nextValue)} />}</Field>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editNoExpiry} onChange={e => setEditNoExpiry(e.target.checked)} />Không hết hạn</label>
          {!editNoExpiry && <Field label="Hết hạn (giờ Việt Nam)" required>{p => <input {...p} type="datetime-local" className="input" value={editExpiresAt} onChange={e => setEditExpiresAt(e.target.value)} />}</Field>}
          <Field label="Lý do" required>
            {props => <textarea {...props} className="input min-h-20" value={reason} onChange={event => setReason(event.target.value)} />}
          </Field>
        </div>
      </ConfirmDialog>
    </div>
  );
}

function GiftCodeForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { notify } = useToast();
  const [code, setCode] = useState('');
  const [includeCoin, setIncludeCoin] = useState(true);
  const [includeHeroes, setIncludeHeroes] = useState(false);
  const [quantity, setQuantity] = useState('200');
  const [heroIds, setHeroIds] = useState<string[]>([]);
  const [heroSearch, setHeroSearch] = useState('');
  const [audience, setAudience] = useState<'all' | 'selected'>('all');
  const [recipients, setRecipients] = useState<GiftCodePlayerDto[]>([]);
  const [usageMode, setUsageMode] = useState<'per_player' | 'single_use'>('per_player');
  const [startsAt, setStartsAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [timed, setTimed] = useState(false);
  const [limit, setLimit] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const heroes = useResource<AdminHeroPageDto>(signal => api.get('/admin/heroes?enabled=true&limit=200', signal), []);
  const selectedHeroes = heroes.data?.items.filter(h => heroIds.includes(h.id)) ?? [];
  const visibleHeroes = heroes.data?.items.filter(h => `${h.name} ${h.code} ${h.classCode} ${classLabel(h.classCode)}`.toLocaleLowerCase().includes(heroSearch.toLocaleLowerCase())) ?? [];
  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    try {
      const coinAmount = includeCoin ? positiveInteger(quantity) : 0;
      const rewardHeroIds = includeHeroes ? heroIds : [];
      if (!coinAmount && !rewardHeroIds.length) throw new Error('Hãy chọn xu hoặc ít nhất một tướng.');
      const maxRedemptions = usageMode === 'single_use' ? 1 : optionalLimit(limit);
      if (code.trim() && !/^[A-Z0-9_-]{3,64}$/i.test(code.trim())) throw new Error('Nhập từ 3 đến 64 ký tự. Chỉ dùng chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.');

      if (audience === 'selected' && recipients.length === 0) throw new Error('Hãy chọn ít nhất một người nhận.');
      const start = startsAt ? vietnamDateTimeIso(startsAt) : null;
      const expiry = timed && expiresAt ? vietnamDateTimeIso(expiresAt) : null;
      if (timed && !expiry) throw new Error('Hãy chọn thời điểm hết hạn.');
      if (expiry && Date.parse(expiry) <= (start ? Date.parse(start) : Date.now())) throw new Error('Thời điểm hết hạn phải sau thời điểm bắt đầu.');
      if (!reason.trim()) throw new Error('Hãy ghi lý do tạo mã.');
      setSaving(true);
      const created = await api.post<AdminGiftCodeDto>('/admin/gift-codes', {
        code: code.trim().toUpperCase() || null, rewardKind: 'bundle', rewardQuantity: 1, coinAmount, rewardHeroIds,
        rewardHeroId: null, rewardCosmeticId: null,
        startsAt: start, expiresAt: expiry, maxRedemptions, maxPerPlayer: 1,
        audience, usageMode, playerIds: audience === 'selected' ? recipients.map(p => p.playerId) : [],
        isActive: true, reason: reason.trim()
      });
      notify(`Đã tạo mã ${created.code}.`); onSaved(); onClose();
    } catch (e) { notify(e instanceof Error ? e.message : 'Không tạo được mã.', 'danger'); }
    finally { setSaving(false); }
  };
  const close = () => { if (!saving) onClose(); };
  return <Drawer open title="Tạo mã quà tặng" subtitle="Chọn quà và người nhận, sau đó đặt giới hạn và thời gian sử dụng. Mã chỉ mất một lượt khi người chơi nhận được quà." onClose={close}
    footer={<div className="flex justify-end gap-2"><Button variant="ghost" disabled={saving} onClick={close}>Hủy</Button>
      <Button variant="primary" loading={saving} onClick={() => submit()}>Tạo mã</Button></div>}>
    <form className="space-y-6" onSubmit={submit}>
      <section className="space-y-3"><h3 className="font-semibold text-ink">1. Phần thưởng</h3>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeCoin} onChange={e => setIncludeCoin(e.target.checked)} />Tặng xu</label>
        {includeCoin && <Field label="Số xu" required>{p => <IntegerInput {...p} className="input" value={quantity} onValueChange={nextValue => setQuantity(nextValue)} />}</Field>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeHeroes} onChange={e => setIncludeHeroes(e.target.checked)} />Tặng tướng</label>
        {includeHeroes && <div className="space-y-3 rounded-lg border border-border p-3">
          <p className="text-xs text-ink-muted">Đã chọn {heroIds.length}/50 tướng. Tướng đã sở hữu sẽ được bỏ qua, các quà còn lại vẫn được trao.</p>
          <input aria-label="Tìm tướng quà tặng" className="input" placeholder="Tìm tên, mã hoặc loại quân…" value={heroSearch} onChange={e => setHeroSearch(e.target.value)} />
          {!!selectedHeroes.length && <div className="flex flex-wrap gap-2">{selectedHeroes.map(h => <button type="button" key={h.id} aria-label={`Bỏ tướng ${h.name}`} className="rounded border border-gold-600/40 px-2 py-1 text-xs text-gold-500" onClick={() => setHeroIds(ids => ids.filter(id => id !== h.id))}>{h.name} ×</button>)}</div>}
          {heroes.error ? <ErrorState error={heroes.error} onRetry={heroes.reload} /> : heroes.loading ? <p role="status">Đang tải tướng…</p> :
            <div className="max-h-64 overflow-y-auto">{visibleHeroes.map(h => <label key={h.id} className="flex cursor-pointer items-center gap-3 border-b border-border py-2 text-sm">
              <input type="checkbox" checked={heroIds.includes(h.id)} disabled={!heroIds.includes(h.id) && heroIds.length >= 50} onChange={() => setHeroIds(ids => ids.includes(h.id) ? ids.filter(id => id !== h.id) : [...ids, h.id])} />
              <span>{h.name}<small className="block text-ink-muted">{classLabel(h.classCode)} · {h.code}</small></span></label>)}{!visibleHeroes.length && <p className="text-sm text-ink-muted">Không tìm thấy tướng.</p>}</div>}
        </div>}
        <p className="text-xs text-ink-muted">Có thể tặng xu và nhiều tướng trong cùng một mã. Nếu người chơi đã có tất cả tướng được tặng và mã không tặng xu, họ không mất lượt nhận.</p>
      </section>
      <section className="space-y-3"><h3 className="font-semibold text-ink">2. Ai được nhận?</h3>
        <div className="grid gap-2 sm:grid-cols-2">{(['all', 'selected'] as const).map(v =>
          <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-3 text-sm">
            <input type="radio" name="audience" value={v} checked={audience === v} onChange={() => setAudience(v)} />
            {v === 'all' ? 'Tất cả người chơi' : 'Chỉ tài khoản được chọn'}</label>)}</div>
        {audience === 'selected' && <GiftRecipientPicker selected={recipients} onChange={setRecipients} />}
      </section>
      <section className="space-y-3"><h3 className="font-semibold text-ink">3. Giới hạn sử dụng</h3>
        {(['per_player', 'single_use'] as const).map(v => <label key={v} className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-sm">
          <input type="radio" name="usage-mode" value={v} checked={usageMode === v} onChange={() => setUsageMode(v)} />
          <span>{v === 'per_player' ? 'Mỗi tài khoản nhận một lần' : 'Chỉ một tài khoản được nhận'}
            <small className="mt-1 block text-ink-muted">{v === 'per_player' ? 'Mỗi tài khoản đủ điều kiện có thể nhận quà một lần khi mã còn lượt.' : 'Ngay khi một tài khoản nhận quà thành công, mọi tài khoản khác đều không thể dùng mã này.'}</small></span></label>)}
        {usageMode === 'per_player' && <Field label="Tổng lượt nhận tối đa" hint="Tổng số lượt nhận của tất cả tài khoản cộng lại. Để trống nếu không giới hạn.">
          {p => <IntegerInput {...p} placeholder="Không giới hạn" className="input" value={limit} onValueChange={nextValue => setLimit(nextValue)} />}</Field>}
      </section>
      <section className="space-y-3"><h3 className="font-semibold text-ink">4. Mã và thời gian</h3>
        <Field label="Mã quà tặng" hint="Để trống để hệ thống tự tạo mã. Chữ hoa và chữ thường được xem là giống nhau.">{p => <input {...p} className="input font-mono" maxLength={64} placeholder="VD: HEROCHESSWELCOME" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />}</Field>
        <Field label="Bắt đầu (giờ Việt Nam)" hint="Để trống nếu muốn dùng mã ngay.">{p => <input {...p} type="datetime-local" className="input" value={startsAt} onChange={e => setStartsAt(e.target.value)} />}</Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={timed} onChange={e => setTimed(e.target.checked)} />Có thời hạn sử dụng</label>
        {timed ? <Field label="Hết hạn (giờ Việt Nam)" required>{p => <input {...p} type="datetime-local" className="input" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} />}</Field> : <p className="text-sm text-ink-muted">Mã không hết hạn theo thời gian. Người chơi vẫn cần chờ đến ngày bắt đầu và chỉ có thể nhận quà khi mã đang bật và còn lượt.</p>}
      </section>
      <div className="rounded-lg border border-gold-600/40 bg-gold-700/10 p-4 text-sm" aria-live="polite">
        <p className="font-semibold text-ink">Kiểm tra trước khi tạo</p>
        <p className="mt-2">Quà: {[includeCoin ? `${formatCoin(quantity || '0')} xu` : '', includeHeroes ? selectedHeroes.map(h => h.name).join(', ') : ''].filter(Boolean).join(' + ') || 'Chưa chọn quà'}</p>
        <p>Người nhận: {audience === 'all' ? 'Tất cả người chơi' : `${recipients.length} tài khoản đã chọn`}</p>
        <p>{usageMode === 'single_use' ? 'Mã hết lượt ngay khi một tài khoản nhận quà thành công' : `Mỗi tài khoản một lần · tổng ${limit ? formatCoin(limit) : 'không giới hạn'}`}</p>
        <p>{timed ? `Hết hạn: ${expiresAt ? formatDateTime(vietnamDateTimeIso(expiresAt)) : 'Chưa chọn'}` : 'Không hết hạn'}</p>
      </div>
      <Field label="Lý do tạo mã" required hint="Ghi trong nhật ký quản trị.">{p => <textarea {...p} maxLength={500} className="input min-h-20" value={reason} onChange={e => setReason(e.target.value)} placeholder="VD: quà sự kiện, đền bù cho người chơi…" />}</Field>
    </form>
  </Drawer>;
}

function GiftRecipientPicker({ selected, onChange }: { selected: GiftCodePlayerDto[]; onChange: (p: GiftCodePlayerDto[]) => void }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'name' | 'uid'>('name');
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  useEffect(() => { const timer = setTimeout(() => { setSearch(query); setCursors([null]); }, 300); return () => clearTimeout(timer); }, [query]);
  const cursor = cursors[cursors.length - 1];
  const page = useResource<GiftCodePlayerPageDto>(signal => api.get(`/admin/gift-codes/players${buildQuery({ query: search, sort, cursor, limit: 20 })}`, signal), [search, sort, cursor]);
  return <div className="space-y-3 rounded-lg border border-border p-3">
    <div className="flex flex-wrap gap-2"><input aria-label="Tìm người nhận" className="input min-w-0 flex-1" placeholder="Tìm tên hoặc mã người chơi…" value={query} onChange={e => setQuery(e.target.value)} />
      <select aria-label="Sắp xếp người nhận" className="input w-auto" value={sort} onChange={e => { setSort(e.target.value as 'name' | 'uid'); setCursors([null]); }}><option value="name">Theo tên</option><option value="uid">Theo mã người chơi</option></select></div>
    <p className="text-xs text-ink-muted">Đã chọn {selected.length}/200 tài khoản. Chỉ hiển thị người chơi đang hoạt động.</p>
    {selected.length > 0 && <div className="max-h-36 overflow-y-auto rounded bg-surface-2 p-2">
      {selected.map(p => <div key={p.playerId} className="flex items-center justify-between gap-2 py-1 text-sm"><span>{p.displayName} <code className="text-xs text-ink-muted">{p.uid}</code></span>
        <button type="button" aria-label={`Bỏ ${p.displayName}`} className="text-danger" onClick={() => onChange(selected.filter(x => x.playerId !== p.playerId))}>Bỏ</button></div>)}
    </div>}
    {page.error ? <ErrorState error={page.error} onRetry={page.reload} /> : page.loading ? <p role="status" className="text-sm text-ink-muted">Đang tải người chơi…</p> : !page.data?.items.length ? <EmptyState title="Không tìm thấy người chơi" /> :
      <div className="max-h-64 overflow-y-auto">{page.data.items.map(p => {
        const checked = selected.some(x => x.playerId === p.playerId);
        return <label key={p.playerId} className="flex cursor-pointer items-center gap-3 border-b border-border py-2 text-sm">
          <input type="checkbox" checked={checked} disabled={!checked && selected.length >= 200} onChange={() => onChange(checked ? selected.filter(x => x.playerId !== p.playerId) : [...selected, p])} />
          <span>{p.displayName}<code className="mt-0.5 block text-xs text-ink-muted">Mã người chơi: {p.uid}</code></span></label>;
      })}</div>}
    <div className="flex items-center justify-between gap-2"><Button variant="ghost" disabled={page.loading || cursors.length === 1} onClick={() => setCursors(c => c.slice(0, -1))}>Trước</Button>
      <small className="text-ink-muted">Trang {formatNumber(cursors.length)} · {formatNumber(page.data?.total ?? 0)} người</small>
      <Button variant="ghost" disabled={page.loading || !page.data?.nextCursor} onClick={() => { if (page.data?.nextCursor) setCursors(c => [...c, page.data!.nextCursor]); }}>Sau</Button></div>
  </div>;
}


function RedemptionsDrawer({ code, onClose }: { code: AdminGiftCodeDto; onClose: () => void }) {
  const { notify } = useToast();
  const page = usePagedResource<AdminGiftCodeRedemptionDto>((cursor, signal) =>
    api.get(`/admin/gift-codes/${code.id}/redemptions${buildQuery({ cursor, limit: 50 })}`, signal), [code.id]);
  async function copy() {
    try { await navigator.clipboard.writeText(code.code); notify('Đã sao chép mã.'); }
    catch { notify('Không sao chép được. Hãy chọn mã để sao chép thủ công.', 'danger'); }
  }
  return <Drawer open title={`Lịch sử — ${code.code}`} subtitle={`${formatNumber(page.total)} lượt nhận quà`} onClose={onClose} width="max-w-3xl">
    <div className="space-y-4">
      <div className="flex items-center gap-2"><code className="flex-1 rounded border border-border p-3">{code.code}</code><Button variant="secondary" icon={<Copy size={15} />} onClick={copy}>Sao chép</Button></div>
      <div className="rounded-lg border border-border p-3 text-sm"><p>{code.usageMode === 'single_use' ? 'Chỉ một tài khoản được nhận' : 'Một lần mỗi tài khoản'} · {code.audience === 'selected' ? 'Chỉ tài khoản được chọn' : 'Tất cả người chơi'}</p>
        <p className="mt-1 text-ink-muted">{code.expiresAt ? `Hết hạn ${formatDateTime(code.expiresAt)}` : 'Không hết hạn'}</p>
        {!!code.recipients?.length && <div className="mt-2 max-h-44 overflow-y-auto">{code.recipients.map(p => <p key={p.playerId} className="py-1">{p.displayName} · <code>{p.uid}</code></p>)}</div>}
      </div>
      {page.error ? <ErrorState error={page.error} onRetry={page.reload} /> : page.loading ? <TableSkeleton rows={4} columns={4} /> :
        !page.items.length ? <EmptyState title="Chưa có lượt nhận quà" icon={<Ticket size={20} />} /> : <>
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Thời điểm</th><th>Người chơi</th><th>Phần thưởng</th><th>Số dư xu sau khi nhận</th></tr></thead>
            <tbody>{page.items.map(row => <tr key={row.id}><td>{formatDateTime(row.redeemedAt)}</td><td>{row.playerDisplayName || '—'}</td>
              <td>{rewardSummary(row)}{!!row.rewards?.skippedHeroIds?.length && <small className="block text-ink-muted">Bỏ qua {row.rewards.skippedHeroIds.length} tướng đã sở hữu</small>}</td><td>{row.coinBalanceAfter === null ? '—' : formatNumber(row.coinBalanceAfter)}</td></tr>)}</tbody></table></div>
          {page.nextCursor && <Button variant="secondary" loading={page.loadingMore} onClick={page.loadMore}>Tải thêm</Button>}
        </>}
    </div>
  </Drawer>;
}
