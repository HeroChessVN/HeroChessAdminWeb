import { useState } from 'react';
import { api } from '../lib/api';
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

export function SkillsPage() {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_HERO);
  const { notify } = useToast();
  const resource = useResource<SkillTiming[]>(signal => api.get('/admin/skill-timings', signal), []);
  const [tab, setTab] = useState<'team' | 'hero'>('team');
  const [search, setSearch] = useState('');
  const [faction, setFaction] = useState('');
  const [editing, setEditing] = useState<SkillTiming | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const factions = [...new Set(resource.data?.filter(s => s.kind === 'team' && s.factionCode).map(s => s.factionCode!))];
  const rows = resource.data?.filter(s => s.kind === tab && (!faction || (faction === 'command' ? !s.factionCode : s.factionCode === faction)) &&
    `${s.name} ${s.code} ${s.heroes.join(' ')}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())) ?? [];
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
      actions={<Button variant="secondary" onClick={resource.reload}>Làm mới</Button>}>
      <p className="mb-4 rounded-lg border border-gold-600/40 bg-gold-700/10 p-3 text-sm">Thông số mới được chụp khi chốt đội hình vào trận. Trận đã chốt đội hình tiếp tục dùng snapshot cũ.</p>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Loại kỹ năng">
        {(['team', 'hero'] as const).map(kind => <button key={kind} role="tab" aria-selected={tab === kind} className={`rounded-lg border border-border px-4 py-2 text-sm ${tab === kind ? 'bg-gold-500/15 text-gold-400' : 'text-ink-muted'}`} onClick={() => { setTab(kind); setFaction(''); }}>{kind === 'team' ? 'Command / Faction Skill' : 'Hero Trait'}</button>)}
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2"><input aria-label="Tìm kỹ năng" className="input" placeholder="Tìm tên kỹ năng hoặc hero…" value={search} onChange={e => setSearch(e.target.value)} />
        {tab === 'team' && <select aria-label="Lọc phe" className="input" value={faction} onChange={e => setFaction(e.target.value)}><option value="">Tất cả</option><option value="command">Command Skill chung</option>{factions.map(f => <option key={f} value={f}>{f}</option>)}</select>}</div>
      {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> : resource.loading ? <p role="status">Đang tải kỹ năng…</p> : !rows.length ? <p>Không có kỹ năng phù hợp.</p> :
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Kỹ năng</th><th>Hero / Phe</th><th>Thông số (lượt chung)</th><th>Thao tác</th></tr></thead><tbody>{rows.map(s => <tr key={s.kind + s.id}>
          <td><p className="font-semibold text-ink">{s.name}</p><small className="text-ink-muted">{s.code}</small></td><td>{s.factionCode || s.heroes.join(', ') || 'Dùng chung'}</td>
          <td>{s.timers.length ? s.timers.map(t => <p key={t.key}>{t.label}: <strong>{t.value ?? 'Chưa cấu hình'}</strong></p>) : <span className="text-ink-muted">Không có bộ đếm có thể chỉnh</span>}</td>
          <td>{writable && s.timers.length > 0 && <Button variant="secondary" onClick={() => edit(s)}>Chỉnh thông số</Button>}</td></tr>)}</tbody></table></div>}
    </Card>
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
