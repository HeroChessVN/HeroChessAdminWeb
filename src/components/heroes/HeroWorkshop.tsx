import { classLabel } from '../../lib/classLabel';
import { formatNumber } from '../../lib/format';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorState } from '../ui/ErrorState';
import { Drawer } from '../ui/Drawer';
import { useToast } from '../ui/Toast';

type Estimate = { basic: number; effect: number; range: number; duration: number; cooldown: number; condition: number; raw: number; suggested: number };
type Template = { key: string; label: string; classCode: string; kind: string; fields: { key: string; label: string; min: number; max: number; defaultValue: number }[] };
type Entry = { id: string; code: string; name: string; description?: string | null };
type Trait = Entry & { implementationKey: string; revision: string; parameters: Record<string, number>; estimate?: Estimate; heroId?: string };
type Workshop = {
  characters: Entry[]; templates: Template[]; traits: Trait[]; maximum: number; baseSp: Record<string, number>;
  heroes: { id: string; name: string; classCode: string; characterId?: string; traitId?: string; setupPoints: number;
    hasModel: boolean; isEnabled: boolean; publishedSp?: number; estimate?: Estimate }[];
};
export const useWorkshop = () => useResource<Workshop>(signal => api.get('/admin/hero-workshop', signal), []);

function breakdown(e: Estimate) {
  const adjustments = [['hiệu ứng', e.effect], ['tầm', e.range], ['hiệu lực', e.duration], ['hồi chiêu', e.cooldown], ['điều kiện', -e.condition]] as const;
  return ['Điểm ban đầu ' + formatNumber(e.basic), ...adjustments.filter(([, n]) => n).map(([label, n]) => label + ' ' + (n > 0 ? '+' : '') + formatNumber(n)),
    e.raw > e.suggested ? 'Giới hạn ' + formatNumber(e.suggested) : ''].filter(Boolean).join(' · ');
}

export function HeroWorkshop({ tab, writable }: { tab: string; writable: boolean }) {
  const resource = useWorkshop();
  const [filter, setFilter] = useState('');
  const [edit, setEdit] = useState<Partial<Trait> | null>(null);
  const { data } = resource;
  if (resource.error) return <ErrorState error={resource.error} onRetry={resource.reload} />;
  if (!data) return <p role="status">Đang tải danh mục…</p>;
  const sp = tab === 'Bảng điểm đội hình';
  const trait = tab === 'Nội tại tướng';
  const matches = (s: string) => s.toLowerCase().includes(filter.trim().toLowerCase());
  return <Card title={tab} description={sp ? 'Tạo tướng hoặc đổi nội tại sẽ tự tính điểm đội hình. Mức nhập tay được giữ đến khi đổi nội tại hoặc chỉnh các tham số tính điểm. Giới hạn hiện tại là ' + formatNumber(data.maximum) + ' điểm đội hình.'
    : trait ? 'Nội tại là khả năng riêng của tướng. Mỗi nội tại chỉ gán cho một tướng. Chọn “Sao chép” để tạo nội tại tương tự cho tướng khác.'
    : 'Tạo nhân vật trước, sau đó chọn nhân vật trong mục Thêm tướng. Có thể lưu tướng chưa có mô hình ở trạng thái tắt.'}
    actions={!sp && writable && <Button onClick={() => setEdit({})}>Thêm {trait ? 'nội tại' : 'nhân vật'}</Button>}>
    <input className="input mb-4" type="search" aria-label="Tìm trong danh mục" placeholder="Tìm theo tên, mã hoặc loại quân" value={filter} onChange={e => setFilter(e.target.value)} />
    <div className="table-scroll">
    {sp ? <table className="data-table"><thead><tr><th>Tướng</th><th>Đang soạn</th><th>Điểm đội hình đã phát hành</th><th>Theo công thức</th><th>Cách tính</th></tr></thead>
      <tbody>{data.heroes.filter(h => matches([h.name, h.classCode, classLabel(h.classCode)].join(' '))).map(h => <tr key={h.id}>
        <td>{h.name}<div className="text-xs text-ink-muted">{classLabel(h.classCode)}</div></td>
        <td>{formatNumber(h.setupPoints)} điểm đội hình · {!h.hasModel ? 'Thiếu mô hình' : !h.isEnabled ? 'Đã tắt' : 'Đã bật'}</td><td>{h.publishedSp == null ? 'Chưa phát hành' : formatNumber(h.publishedSp)}</td>
        <td className={h.estimate && h.estimate.suggested !== h.setupPoints ? 'text-gold-500' : ''}>{formatNumber(h.estimate?.suggested)}</td>
        <td>{h.estimate ? breakdown(h.estimate) : 'Chưa có công thức'}</td></tr>)}</tbody></table>
    : <table className="data-table"><thead><tr><th>Tên và mã</th><th>{trait ? 'Cơ chế' : 'Tiểu sử'}</th><th>Tướng đang dùng</th>{writable && <th>Thao tác</th>}</tr></thead>
      <tbody>{(trait ? data.traits : data.characters).map((item: Partial<Trait> & Entry) => {
        const template = data.templates.find(t => t.key === item.implementationKey);
        const used = data.heroes.filter(h => (trait ? h.traitId : h.characterId) === item.id);
        if (!matches([item.name, item.code, template?.classCode, item.implementationKey, ...used.map(h => h.name + ' ' + classLabel(h.classCode))].join(' '))) return null;
        return <tr key={item.id}><td>{item.name}<div className="font-mono text-xs text-ink-muted">{item.code}</div></td>
          <td className="max-w-sm"><div className="line-clamp-2">{trait ? template?.label ?? item.implementationKey : item.description ?? '—'}</div>{template && classLabel(template.classCode)}</td>
          <td>{used.map(h => h.name + ' · ' + classLabel(h.classCode)).join(', ') || 'Chưa gán cho tướng'}</td>
          {writable && <td><div className="flex gap-2"><Button variant="secondary" onClick={() => setEdit(item)}>Sửa</Button>
          {trait && template && <Button variant="ghost" onClick={() => setEdit({ implementationKey: item.implementationKey, parameters: item.parameters, description: item.description })}>Sao chép</Button>}</div></td>}</tr>;
      })}</tbody></table>}
    </div>
    {edit && writable && <Editor item={edit} trait={trait} data={data} close={() => setEdit(null)} reload={resource.reload} />}
  </Card>;
}

function Editor({ item, trait, data, close, reload }: {
  item: Partial<Trait>; trait: boolean; data: Workshop; close: () => void; reload: () => void;
}) {
  const { notify } = useToast();
  const [key, setKey] = useState(item.implementationKey ?? data.templates[0]?.key);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [remove, setRemove] = useState(false);
  const template = data.templates.find(t => t.key === key);
  const used = !!item.id && data.heroes.some(h => (trait ? h.traitId : h.characterId) === item.id);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? '').trim();
    const path = trait ? '/admin/hero-traits' : '/admin/characters';
    const reason = text('reason');
    const body = { name: text('name'), code: text('code'), description: text('description'), reason,
      ...(trait && { implementationKey: key, revision: item.revision, values: Object.fromEntries(
        (template?.fields ?? []).map(f => [f.key, Number(text(f.key))])) }) };
    if (!reason) return setFailure('Hãy nhập lý do.');
    setBusy(true);
    setFailure('');
    try {
      if (remove && item.id) await api.delete(path + '/' + item.id + '?reason=' + encodeURIComponent(reason));
      else if (item.id) await api.put(path + '/' + item.id, body);
      else await api.post(path, body);
      notify(remove ? 'Đã xóa.' : 'Đã lưu vào danh mục.');
      reload();
      close();
    } catch (e) { setFailure(e instanceof Error ? e.message : 'Không lưu được.'); setBusy(false); }
  };
  return <Drawer open title={(item.id ? 'Sửa ' : 'Thêm ') + (trait ? 'nội tại tướng' : 'nhân vật lịch sử')} onClose={() => { if (!busy) close(); }}>
    <form className="space-y-4" onSubmit={submit}>
      <fieldset hidden={remove} disabled={remove || busy} className="space-y-4">
        {trait && used && <p className="text-sm text-gold-400">Nếu đổi phạm vi, thời gian hiệu lực hoặc hồi chiêu, hệ thống sẽ tính lại điểm đội hình và thay thế cả điểm đã nhập tay. Đổi tên hoặc mô tả vẫn giữ điểm cũ.</p>}
        <label className="block">Mã<input className="input" name="code" required pattern="[A-Za-z0-9_\-]+" maxLength={80} defaultValue={item.code} readOnly={!!item.id} /></label>
        <label className="block">Tên<input className="input" name="name" required maxLength={120} defaultValue={item.name} /></label>
        {trait && <>
          <label className="block">Cơ chế<select className="input" required disabled={!!item.id} value={key} onChange={e => setKey(e.target.value)}>
            {data.templates.map(t => <option value={t.key} key={t.key}>{classLabel(t.classCode)} · {t.label}</option>)}
          </select></label>
          <p className="text-xs text-ink-muted">Mã hiệu ứng · {key}</p>
          {template?.fields.length ? template.fields.map(f => <label className="block" key={key + f.key}>{f.label} · {formatNumber(f.min)}–{formatNumber(f.max)}
            <input className="input" name={f.key} required type="number" step={1} min={f.min} max={f.max}
              defaultValue={(item.implementationKey === key ? item.parameters?.[f.key] : undefined) ?? f.defaultValue} /></label>)
            : <p className="text-sm">Cơ chế này có luật cố định.</p>}
        </>}
        <label className="block">{trait ? 'Mô tả' : 'Tiểu sử'}<textarea className="input" name="description" rows={5} defaultValue={item.description ?? ''} /></label>
      </fieldset>
      {remove && <p role="alert">Xóa “{item.name}”? Thao tác này không thể hoàn tác.</p>}
      <label className="block">Lý do thay đổi<textarea name="reason" required className="input" maxLength={500} /></label>
      {failure && <p role="alert" className="text-danger">{failure}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || (!remove && trait && !template)}>{remove ? 'Xác nhận xóa' : 'Lưu'}</Button>
        {item.id && !used && <Button type="button" variant="ghost" disabled={busy} onClick={() => setRemove(!remove)}>{remove ? 'Quay lại' : 'Xóa'}</Button>}
      </div>
    </form>
  </Drawer>;
}
