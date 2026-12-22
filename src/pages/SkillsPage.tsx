import { formatNumber } from '../lib/format';
import { loadHeroCatalog } from '../lib/adminHeroCatalog';
import { useState } from 'react';
import { BookOpen, Clock3, Pencil, ShieldCheck, TriangleAlert } from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { AdminHeroDto, AdminSkillDto } from '../lib/types';
import { matchLabel } from '../lib/matchLabels';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_HERO } from '../lib/permissions';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { Drawer } from '../components/ui/Drawer';
import { ErrorState } from '../components/ui/ErrorState';
import { useToast } from '../components/ui/Toast';
import { timerValues, type SkillTiming } from '../lib/skillTimings';

type TraitFilter = '' | 'assigned' | 'unassigned';
type TraitOrder = 'name' | 'trait' | 'sp-asc' | 'sp-desc' | 'assigned' | 'unassigned';
type TraitMetadata = Pick<AdminSkillDto, 'id' | 'name' | 'description'>;
interface SkillDetails { id: string; name: string; skill?: SkillTiming; hero?: AdminHeroDto }

export function SkillsPage() {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_HERO);
  const { notify } = useToast();
  const resource = useResource<SkillTiming[]>(signal => api.get('/admin/skill-timings', signal), []);
  const [tab, setTab] = useState<'team' | 'hero'>('team');
  const [search, setSearch] = useState('');
  const [teamOrder, setTeamOrder] = useState<'asc' | 'desc'>('asc');
  const [details, setDetails] = useState<SkillDetails | null>(null);
  const descriptions = useResource<TraitMetadata[]>(async signal => tab === 'team'
    ? api.get<AdminSkillDto[]>('/admin/skills', signal)
    : (await api.get<{ traits: TraitMetadata[] }>('/catalog', signal)).traits, [tab]);
  const [faction, setFaction] = useState('');
  const [traitFilter, setTraitFilter] = useState<TraitFilter>('');
  const [traitOrder, setTraitOrder] = useState<TraitOrder>('name');
  const catalog = useResource<AdminHeroDto[]>(signal => tab === 'hero' ? loadHeroCatalog(signal) : Promise.resolve([]), [tab]);
  const [editing, setEditing] = useState<SkillTiming | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const factions = [...new Set(resource.data?.filter(s => s.kind === 'team' && s.factionCode).map(s => s.factionCode!))];
  const rows = resource.data?.filter(s => s.kind === tab && (!faction || (faction === 'command' ? !s.factionCode : s.factionCode === faction)) &&
    `${s.name} ${s.code} ${s.heroes.join(' ')}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => (teamOrder === 'asc' ? 1 : -1) * a.name.localeCompare(b.name, 'vi') || a.code.localeCompare(b.code)) ?? [];
  const query = search.trim().toLocaleLowerCase('vi');
  const traits = new Map(resource.data?.filter(skill => skill.kind === 'hero').map(skill => [skill.id, skill]));
  const heroRows = (catalog.data ?? [])
    .map(hero => ({ hero, trait: hero.traitId ? traits.get(hero.traitId) : undefined }))
    .filter(({ hero, trait }) =>
      (!traitFilter || (traitFilter === 'assigned') === Boolean(hero.traitId)) &&
      [hero.name, hero.code, trait?.name, hero.traitCode].join(' ').toLocaleLowerCase('vi').includes(query))
    .sort((a, b) => {
      const assigned = Number(Boolean(b.hero.traitId)) - Number(Boolean(a.hero.traitId));
      const groupOrder = traitOrder === 'assigned' ? assigned : traitOrder === 'unassigned' ? -assigned : 0;
      const points = a.hero.setupPoints - b.hero.setupPoints;
      const pointsOrder = traitOrder === 'sp-asc' ? points : traitOrder === 'sp-desc' ? -points : 0;
      const traitOrderByName = traitOrder === 'trait'
        ? Number(!a.hero.traitId) - Number(!b.hero.traitId) ||
          (a.trait?.name ?? a.hero.traitCode ?? '').localeCompare(b.trait?.name ?? b.hero.traitCode ?? '', 'vi')
        : 0;
      return groupOrder || pointsOrder || traitOrderByName || a.hero.name.localeCompare(b.hero.name, 'vi') || a.hero.code.localeCompare(b.hero.code);
    });
  const description = descriptions.data?.find(item => item.id === details?.id)?.description;
  const detailSkill = details ? resource.data?.find(skill => skill.id === details.id &&
    skill.kind === (details.hero ? 'hero' : 'team')) ?? details.skill : undefined;
  const editingTimer = editing?.timers.filter(timer => Number(values[timer.key]) !== timer.value) ?? [];
  function reload() {
    resource.reload();
    descriptions.reload();
    if (tab === 'hero') catalog.reload();
  }
  const unit = (key: string) => key === 'maxUses' ? 'lần/trận' : 'lượt chung';
  function renderTimers(skill: SkillTiming) {
    return skill.timers.length ? skill.timers.map(t => <p key={t.key}>{t.label}: <strong>{t.value == null ? 'Chưa đặt giá trị' : formatNumber(t.value)} {unit(t.key)}</strong></p>)
      : <span className="text-ink-muted">Không có thông số thời gian để chỉnh</span>;
  }
  function renderEdit(skill: SkillTiming) {
    return writable && skill.timers.length > 0 && <Button variant="secondary" onClick={() => edit(skill)}>Chỉnh thông số</Button>;
  }
  function edit(skill: SkillTiming) {
    setEditing(skill); setValues(Object.fromEntries(skill.timers.map(t => [t.key, t.value?.toString() ?? ''])));
    setPreview(false); setReason(''); setError(''); setStale(false);
  }
  function review() {
    if (!editing || stale) return;
    try {
      const parsed = timerValues(editing, values);
      if (!editing.timers.some(t => parsed[t.key] !== t.value)) throw new Error('Chưa có thông số nào thay đổi.');
      if (!reason.trim() || reason.trim().length > 500) throw new Error('Nhập lý do thay đổi từ 1 đến 500 ký tự.');
      setError(''); setPreview(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Kiểm tra giá trị.'); }
  }
  async function save() {
    if (!editing || !writable || saving || stale) return;
    try {
      if (!reason.trim() || reason.trim().length > 500) throw new Error('Nhập lý do từ 1 đến 500 ký tự.');
      const parsed = timerValues(editing, values);
      setSaving(true); setError('');
      await api.patch(`/admin/skill-timings/${editing.kind}/${editing.id}`, { revision: editing.revision, values: parsed, reason: reason.trim() });
      notify('Đã lưu vào danh mục. Hãy sao chép danh mục vào bản nháp rồi phát hành để áp dụng cho trận mới.');
      setEditing(null); setDetails(null); resource.reload();
    } catch (e) {
      const changed = e instanceof ApiError && e.code === 'SKILL_TIMING_CHANGED';
      setStale(changed);
      setPreview(false);
      setError(changed ? 'Thông số đã thay đổi. Tải lại dữ liệu trước khi chỉnh sửa tiếp.'
        : e instanceof Error ? e.message : 'Không thể lưu thông số. Vui lòng thử lại.');
    }
    finally { setSaving(false); }
  }
  return <div className="space-y-5">
    <Card title="Thông số kỹ năng" description="Mỗi khi một bên đi xong, hệ thống tính một lượt chung. Ví dụ, Đỏ và Đen mỗi bên đi xong một lượt thì tính là hai lượt chung. Hồi chiêu và thời gian hiệu lực chưa giảm ở lượt kích hoạt."
      actions={<Button variant="secondary" onClick={reload}>Làm mới</Button>}>
      <p className="mb-4 rounded-lg border border-gold-600/40 bg-gold-700/10 p-3 text-sm">Trận đã chốt đội hình vẫn dùng thông số cũ. Để áp dụng thay đổi cho trận mới, hãy sao chép danh mục vào bản nháp ở trang Phiên bản luật rồi phát hành.</p>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Loại kỹ năng">
        {(['team', 'hero'] as const).map(kind => <button key={kind} role="tab" aria-selected={tab === kind} className={`rounded-lg border border-border px-4 py-2 text-sm ${tab === kind ? 'bg-gold-500/15 text-gold-400' : 'text-ink-muted'}`} onClick={() => { setTab(kind); setFaction(''); }}>{kind === 'team' ? 'Kỹ năng đội và phe' : 'Nội tại tướng'}</button>)}
      </div>
      <div className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3"><input aria-label="Tìm kỹ năng" className="input" placeholder="Tìm tên kỹ năng hoặc tướng…" value={search} onChange={e => setSearch(e.target.value)} />
        {tab === 'team' && <select aria-label="Lọc phe" className="input" value={faction} onChange={e => setFaction(e.target.value)}><option value="">Tất cả</option><option value="command">Kỹ năng dùng chung</option>{factions.map(f => <option key={f} value={f}>{matchLabel('faction', f)}</option>)}</select>}
        {tab === 'hero' && <>
          <div>
            <label className="field-label" htmlFor="trait-filter">Trạng thái nội tại</label>
            <select id="trait-filter" className="input" value={traitFilter} onChange={event => setTraitFilter(event.target.value as TraitFilter)}>
              <option value="">Tất cả tướng</option>
              <option value="assigned">Có nội tại</option>
              <option value="unassigned">Chưa có nội tại</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="trait-order">Sắp xếp</label>
            <select id="trait-order" className="input" value={traitOrder} onChange={event => setTraitOrder(event.target.value as TraitOrder)}>
              <option value="name">Tên tướng (A–Z)</option>
              <option value="trait">Tên nội tại (A–Z)</option>
              <option value="sp-asc">Điểm đội hình (thấp đến cao)</option>
              <option value="sp-desc">Điểm đội hình (cao đến thấp)</option>
              <option value="assigned">Có nội tại trước</option>
              <option value="unassigned">Chưa có nội tại trước</option>
            </select>
          </div>
        </>}
        {tab === 'team' && <div>
          <label className="field-label" htmlFor="team-order">Sắp xếp</label>
          <select id="team-order" className="input" value={teamOrder} onChange={event => setTeamOrder(event.target.value as 'asc' | 'desc')}>
            <option value="asc">Tên kỹ năng (A–Z)</option>
            <option value="desc">Tên kỹ năng (Z–A)</option>
          </select>
        </div>}
      </div>
      {tab === 'hero' ? (
        catalog.error || resource.error ? <ErrorState error={catalog.error || resource.error} onRetry={reload} />
          : catalog.loading || resource.loading ? <p role="status">Đang tải danh mục tướng…</p>
          : heroRows.length === 0 ? <p>Không có tướng phù hợp với bộ lọc.</p>
          : <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Tướng</th><th>Nội tại</th><th>Điểm đội hình</th><th>Thông số</th><th>Thao tác</th></tr></thead>
                <tbody>{heroRows.map(({ hero, trait }) => (
                  <tr key={hero.id}>
                    <td className="font-semibold text-ink">{hero.name}</td>
                    <td>{trait?.name ?? hero.traitCode ?? (hero.traitId ? 'Đã gán nội tại' : 'Chưa có nội tại')}</td>
                    <td className="tabular-nums">{formatNumber(hero.setupPoints)} điểm đội hình</td>
                    <td>{trait ? renderTimers(trait) : <span className="text-ink-muted">{hero.traitId ? 'Chưa có dữ liệu thông số' : '—'}</span>}</td>
                    <td><div className="flex flex-wrap gap-1.5">
                      {hero.traitId && <Button variant="ghost" onClick={() => setDetails({ id: hero.traitId!, name: trait?.name ?? descriptions.data?.find(item => item.id === hero.traitId)?.name ?? 'Nội tại tướng', skill: trait, hero })}>Xem chi tiết</Button>}
                      {trait && renderEdit(trait)}
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
      ) : resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> : resource.loading ? <p role="status">Đang tải kỹ năng…</p> : !rows.length ? <p>Không có kỹ năng phù hợp.</p> :
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Kỹ năng</th><th>Tướng / Phe</th><th>Thông số</th><th>Thao tác</th></tr></thead><tbody>{rows.map(s => <tr key={s.kind + s.id}>
          <td><p className="font-semibold text-ink">{s.name}</p><small className="text-ink-muted">{s.code}</small></td><td>{s.factionCode ? matchLabel('faction', s.factionCode) : s.heroes.join(', ') || 'Dùng chung'}</td>
          <td>{s.timers.length ? s.timers.map(t => <p key={t.key}>{t.label}: <strong>{t.value == null ? 'Chưa đặt giá trị' : formatNumber(t.value)} {unit(t.key)}</strong></p>) : <span className="text-ink-muted">Không có thông số thời gian để chỉnh</span>}</td>
          <td><div className="flex flex-wrap gap-1.5">
            <Button variant="ghost" onClick={() => setDetails({ id: s.id, name: s.name, skill: s })}>Xem chi tiết</Button>
            {renderEdit(s)}
          </div></td></tr>)}</tbody></table></div>}
    </Card>
    {details && !editing && (
      <Drawer open width="max-w-[34rem]"
        title={<span className="block whitespace-normal break-words font-display text-2xl leading-tight">{details.name}</span>}
        onClose={() => setDetails(null)}
        footer={writable && detailSkill && detailSkill.timers.length > 0 ? (
          <div className="flex justify-end">
            <Button variant="primary" icon={<Pencil size={15} />} onClick={() => edit(detailSkill)}>Chỉnh thông số</Button>
          </div>
        ) : undefined}>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="gold">{details.hero ? 'Nội tại tướng' : detailSkill?.factionCode ? 'Kỹ năng phe' : 'Kỹ năng dùng chung'}</Badge>
            {details.hero && <>
              <span className="font-semibold">{details.hero.name}</span>
              <span className="text-sm text-ink-muted">Điểm đội hình của tướng · {formatNumber(details.hero.setupPoints)}</span>
            </>}
            {!details.hero && detailSkill?.factionCode && <span className="font-semibold">{matchLabel('faction', detailSkill.factionCode)}</span>}
          </div>
          {!writable && (
            <p className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-ink-muted">
              <ShieldCheck size={16} aria-hidden /> Chỉ có quyền xem
            </p>
          )}
          <section aria-labelledby="skill-description" className="rounded-lg border border-border bg-surface-2 p-4">
            <h3 id="skill-description" className="mb-2 flex items-center gap-2 font-semibold">
              <BookOpen size={16} className="text-gold-500" aria-hidden /> Mô tả kỹ năng
            </h3>
            {descriptions.loading ? <p role="status">Đang tải mô tả…</p>
              : descriptions.error ? <ErrorState error={descriptions.error} title="Không thể tải mô tả kỹ năng" onRetry={descriptions.reload} />
              : <p className="max-w-prose whitespace-pre-wrap break-words leading-relaxed text-ink-muted">{description?.trim() || 'Chưa có mô tả cho kỹ năng này.'}</p>}
          </section>
          <section aria-labelledby="skill-timers" className="rounded-lg border border-border p-4">
            <h3 id="skill-timers" className="mb-2 flex items-center gap-2 font-semibold">
              <Clock3 size={16} className="text-gold-500" aria-hidden /> Thông số thời gian
            </h3>
            {detailSkill?.timers.length ? (
              <dl className="divide-y divide-border">
                {detailSkill.timers.map(timer => <div key={timer.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
                  <dt className="text-ink-muted">{timer.label}</dt>
                  <dd className="font-semibold tabular-nums">{timer.value === null ? 'Chưa đặt giá trị' : `${formatNumber(timer.value)} ${unit(timer.key)}`}</dd>
                </div>)}
              </dl>
            ) : <p className="text-sm text-ink-muted">{detailSkill ? 'Kỹ năng này không có thông số thời gian để điều chỉnh.' : 'Chưa có dữ liệu thông số thời gian.'}</p>}
          </section>
        </div>
      </Drawer>
    )}
    {editing && (
      <Drawer open width="max-w-[34rem]" title={preview ? 'Xác nhận lưu thông số' : 'Chỉnh thông số kỹ năng'}
        subtitle={editing.name}
        onClose={() => { if (!saving) preview ? setPreview(false) : setEditing(null); }}
        footer={<div className="flex flex-wrap justify-end gap-2">
          {preview ? <>
            <Button variant="secondary" disabled={saving} onClick={() => setPreview(false)}>Quay lại chỉnh sửa</Button>
            <Button variant="primary" loading={saving} disabled={!writable} onClick={save}>Xác nhận lưu</Button>
          </> : <>
            <Button variant="ghost" onClick={() => setEditing(null)}>{details ? 'Quay lại chi tiết' : 'Hủy'}</Button>
            {stale ? <Button variant="secondary" onClick={() => { setEditing(null); setDetails(null); resource.reload(); }}>Tải lại dữ liệu</Button>
              : <Button variant="primary" type="submit" form="skill-timing-editor" disabled={!writable}>Xem thay đổi</Button>}
          </>}
        </div>}>
        {preview ? <div className="space-y-4">
          <p className="text-sm text-ink-muted">Kiểm tra giá trị cũ và mới trước khi lưu vào danh mục. Trận đã chốt đội hình vẫn dùng thông số cũ.</p>
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface-2 px-4">
            {editingTimer.map(timer => <div key={timer.key} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
              <dt className="font-medium">{timer.label}</dt>
              <dd className="tabular-nums">
                <span className="text-ink-muted">{timer.value == null ? 'Chưa đặt giá trị' : formatNumber(timer.value)}</span>
                {' → '}<strong>{formatNumber(Number(values[timer.key]))} {unit(timer.key)}</strong>
              </dd>
            </div>)}
          </dl>
          <div>
            <p className="field-label">Lý do thay đổi</p>
            <p className="whitespace-pre-wrap break-words">{reason.trim()}</p>
          </div>
        </div> : (
          <form id="skill-timing-editor" noValidate className="space-y-4" onSubmit={event => { event.preventDefault(); review(); }}>
            {error && <div role="alert" className="flex gap-2 rounded-lg border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />{error}
            </div>}
            <p className="text-sm text-ink-muted">Mỗi khi một bên đi xong, hệ thống tính một lượt chung.</p>
            {editing.timers.some(t => t.key === 'supportTurns') && <p className="rounded-lg bg-surface-2 p-3 text-sm">
              Sau khi kích hoạt Lam Sơn, bạn vẫn có thể đi quân ngay. Nếu hiệu lực là 5 lượt chung, bạn sẽ thấy gợi ý trong lượt này và hai lượt tiếp theo của mình.
            </p>}
            {editing.constraint && <p className="rounded-lg border border-border bg-surface-2 p-3 text-sm">{editing.constraint}</p>}
            {editing.timers.map(timer => (
              <div key={timer.key} className="rounded-lg border border-border bg-surface-2 p-3">
                <Field label={timer.label} required hint={`Hiện tại: ${timer.value == null ? 'chưa đặt giá trị' : formatNumber(timer.value)}. Khoảng cho phép: ${formatNumber(timer.min)}–${formatNumber(timer.max)} ${unit(timer.key)}.`}>
                  {props => <input {...props} className="input bg-panel tabular-nums" type="number" inputMode="numeric"
                    min={timer.min} max={timer.max} step={1} required disabled={stale} value={values[timer.key] ?? ''}
                    onChange={event => setValues(current => ({ ...current, [timer.key]: event.target.value }))} />}
                </Field>
              </div>
            ))}
            <Field label="Lý do thay đổi" required hint="Lý do được lưu vào nhật ký thao tác.">
              {props => <textarea {...props} className="input min-h-24" maxLength={500} required disabled={stale}
                value={reason} onChange={event => setReason(event.target.value)} />}
            </Field>
          </form>
        )}
      </Drawer>
    )}
  </div>;
}
