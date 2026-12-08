import { loadHeroCatalog } from '../lib/adminHeroCatalog';
import { useState } from 'react';
import { api } from '../lib/api';
import type { AdminHeroDto, AdminSkillDto } from '../lib/types';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_HERO } from '../lib/permissions';
import { Card } from '../components/ui/Card';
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
  function reload() {
    resource.reload();
    descriptions.reload();
    if (tab === 'hero') catalog.reload();
  }
  function renderTimers(skill: SkillTiming) {
    return skill.timers.length ? skill.timers.map(t => <p key={t.key}>{t.label}: <strong>{t.value ?? 'Chưa cấu hình'}</strong></p>)
      : <span className="text-ink-muted">Không có bộ đếm có thể chỉnh</span>;
  }
  function renderEdit(skill: SkillTiming) {
    return writable && skill.timers.length > 0 && <Button variant="secondary" onClick={() => edit(skill)}>Chỉnh thông số</Button>;
  }
  function edit(skill: SkillTiming) {
    setEditing(skill); setValues(Object.fromEntries(skill.timers.map(t => [t.key, t.value?.toString() ?? ''])));
    setPreview(false); setReason(''); setError('');
  }
  function review() {
    if (!editing) return;
    try {
      const parsed = timerValues(editing, values);
      if (!editing.timers.some(t => parsed[t.key] !== t.value)) throw new Error('Chưa có thông số nào thay đổi.');
      setError(''); setPreview(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Kiểm tra giá trị.'); }
  }
  async function save() {
    if (!editing || saving) return;
    try {
      if (!reason.trim() || reason.trim().length > 500) throw new Error('Nhập lý do từ 1 đến 500 ký tự.');
      const parsed = timerValues(editing, values);
      setSaving(true); setError('');
      await api.patch(`/admin/skill-timings/${editing.kind}/${editing.id}`, { revision: editing.revision, values: parsed, reason: reason.trim() });
      notify('Đã lưu thông số kỹ năng. Trận đã chốt đội hình giữ nguyên thông số.');
      setEditing(null); resource.reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được thông số.'); }
    finally { setSaving(false); }
  }
  return <div className="space-y-5">
    <Card title="Thông số kỹ năng" description="Hồi chiêu và thời gian hiệu lực tính theo lượt chung. Mỗi bên hoàn tất lượt tính một lượt; không giảm bộ đếm mới tạo ngay tại lượt kích hoạt."
      actions={<Button variant="secondary" onClick={reload}>Làm mới</Button>}>
      <p className="mb-4 rounded-lg border border-gold-600/40 bg-gold-700/10 p-3 text-sm">Thông số mới được chụp khi chốt đội hình vào trận. Trận đã chốt đội hình tiếp tục dùng thông số tại thời điểm chốt.</p>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Loại kỹ năng">
        {(['team', 'hero'] as const).map(kind => <button key={kind} role="tab" aria-selected={tab === kind} className={`rounded-lg border border-border px-4 py-2 text-sm ${tab === kind ? 'bg-gold-500/15 text-gold-400' : 'text-ink-muted'}`} onClick={() => { setTab(kind); setFaction(''); }}>{kind === 'team' ? 'Kỹ năng đội và phe' : 'Nội tại Hero'}</button>)}
      </div>
      <div className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3"><input aria-label="Tìm kỹ năng" className="input" placeholder="Tìm tên kỹ năng hoặc hero…" value={search} onChange={e => setSearch(e.target.value)} />
        {tab === 'team' && <select aria-label="Lọc phe" className="input" value={faction} onChange={e => setFaction(e.target.value)}><option value="">Tất cả</option><option value="command">Kỹ năng dùng chung</option>{factions.map(f => <option key={f} value={f}>{f}</option>)}</select>}
        {tab === 'hero' && <>
          <div>
            <label className="field-label" htmlFor="trait-filter">Trạng thái nội tại</label>
            <select id="trait-filter" className="input" value={traitFilter} onChange={event => setTraitFilter(event.target.value as TraitFilter)}>
              <option value="">Tất cả Hero</option>
              <option value="assigned">Có nội tại</option>
              <option value="unassigned">Chưa có nội tại</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="trait-order">Sắp xếp</label>
            <select id="trait-order" className="input" value={traitOrder} onChange={event => setTraitOrder(event.target.value as TraitOrder)}>
              <option value="name">Tên Hero (A–Z)</option>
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
          : catalog.loading || resource.loading ? <p role="status">Đang tải danh mục Hero…</p>
          : heroRows.length === 0 ? <p>Không có Hero phù hợp với bộ lọc.</p>
          : <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Hero</th><th>Nội tại</th><th>Điểm đội hình</th><th>Thông số (lượt chung)</th><th>Thao tác</th></tr></thead>
                <tbody>{heroRows.map(({ hero, trait }) => (
                  <tr key={hero.id}>
                    <td className="font-semibold text-ink">{hero.name}</td>
                    <td>{trait?.name ?? hero.traitCode ?? (hero.traitId ? 'Đã gán nội tại' : 'Chưa có nội tại')}</td>
                    <td className="tabular-nums">{hero.setupPoints} SP</td>
                    <td>{trait ? renderTimers(trait) : <span className="text-ink-muted">{hero.traitId ? 'Chưa có dữ liệu thông số' : '—'}</span>}</td>
                    <td><div className="flex flex-wrap gap-1.5">
                      {hero.traitId && <Button variant="ghost" onClick={() => setDetails({ id: hero.traitId!, name: trait?.name ?? descriptions.data?.find(item => item.id === hero.traitId)?.name ?? 'Nội tại Hero', skill: trait, hero })}>Xem chi tiết</Button>}
                      {trait && renderEdit(trait)}
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
      ) : resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> : resource.loading ? <p role="status">Đang tải kỹ năng…</p> : !rows.length ? <p>Không có kỹ năng phù hợp.</p> :
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Kỹ năng</th><th>Hero / Phe</th><th>Thông số (lượt chung)</th><th>Thao tác</th></tr></thead><tbody>{rows.map(s => <tr key={s.kind + s.id}>
          <td><p className="font-semibold text-ink">{s.name}</p><small className="text-ink-muted">{s.code}</small></td><td>{s.factionCode || s.heroes.join(', ') || 'Dùng chung'}</td>
          <td>{s.timers.length ? s.timers.map(t => <p key={t.key}>{t.label}: <strong>{t.value ?? 'Chưa cấu hình'}</strong></p>) : <span className="text-ink-muted">Không có bộ đếm có thể chỉnh</span>}</td>
          <td><div className="flex flex-wrap gap-1.5">
            <Button variant="ghost" onClick={() => setDetails({ id: s.id, name: s.name, skill: s })}>Xem chi tiết</Button>
            {renderEdit(s)}
          </div></td></tr>)}</tbody></table></div>}
    </Card>
    {details && <Drawer open title={details.name}
      subtitle={details.hero ? details.hero.name + ' · ' + details.hero.setupPoints + ' SP' : details.skill?.factionCode ? 'Kỹ năng phe · ' + details.skill.factionCode : 'Kỹ năng dùng chung'}
      onClose={() => setDetails(null)}>
      <div className="space-y-5">
        <section aria-labelledby="skill-description">
          <h3 id="skill-description" className="mb-2 font-semibold">Mô tả kỹ năng</h3>
          {descriptions.loading ? <p role="status">Đang tải mô tả…</p>
            : descriptions.error ? <ErrorState error={descriptions.error} onRetry={descriptions.reload} />
            : <p className="whitespace-pre-wrap break-words text-ink-muted">{description?.trim() || 'Chưa có mô tả cho kỹ năng này.'}</p>}
        </section>
        {details.skill && <section aria-labelledby="skill-timers">
          <h3 id="skill-timers" className="mb-2 font-semibold">Thông số (lượt chung)</h3>
          {renderTimers(details.skill)}
        </section>}
      </div>
    </Drawer>}
    {editing && <Drawer open title={editing.name} subtitle="Chỉ chỉnh bộ đếm được hỗ trợ; các tham số khác giữ nguyên." onClose={() => { if (!saving) setEditing(null); }} footer={<div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" disabled={saving} onClick={() => setEditing(null)}>Hủy</Button>
      <Button variant="secondary" disabled={saving} onClick={() => { setEditing(null); resource.reload(); }}>Tải lại dữ liệu</Button>
      {preview ? <><Button variant="secondary" disabled={saving} onClick={() => setPreview(false)}>Sửa lại</Button><Button variant="primary" loading={saving} onClick={save}>Xác nhận lưu</Button></> : <Button variant="primary" onClick={review}>Xem thay đổi</Button>}
    </div>}>
      <div className="space-y-4"><p className="text-sm font-semibold text-ink">{editing.heroes.join(', ') || editing.factionCode || 'Kỹ năng dùng chung'}</p><p className="text-sm text-ink-muted">Đơn vị: lượt chung. Mỗi bên hoàn tất lượt tính một lượt; không trừ ngay tại lượt kích hoạt.</p>
        {editing.constraint && <p className="rounded border border-gold-600/40 p-3 text-sm text-gold-400">{editing.constraint}</p>}
        {preview ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Thông số</th><th>Hiện tại</th><th>Sau khi lưu</th></tr></thead><tbody>{editing.timers.map(t => <tr key={t.key}><td>{t.label}</td><td>{t.value ?? 'Chưa cấu hình'}</td><td className={String(t.value) !== values[t.key] ? 'text-gold-400 font-semibold' : ''}>{values[t.key]}</td></tr>)}</tbody></table></div> : editing.timers.map(t => <Field key={t.key} label={t.label} required hint={`${t.min}–${t.max} lượt chung`}>{p => <input {...p} type="number" min={t.min} max={t.max} step="1" className="input" value={values[t.key]} onChange={e => setValues(v => ({ ...v, [t.key]: e.target.value }))} />}</Field>)}
        <Field label="Lý do thay đổi" required hint="Được lưu vào nhật ký quản trị.">{p => <textarea {...p} className="input min-h-24" maxLength={500} value={reason} disabled={saving} onChange={e => setReason(e.target.value)} />}</Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Drawer>}
  </div>;
}
