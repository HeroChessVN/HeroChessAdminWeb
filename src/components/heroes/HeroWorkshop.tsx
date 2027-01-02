import {useSearchParams} from 'react-router-dom';
import { CatalogBadge, useCatalogStatus } from '../releases/CatalogStatus';
import { classLabel } from '../../lib/classLabel';
import { formatNumber } from '../../lib/format';
import { useState, type ReactNode } from 'react';
import { api } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { Copy, Pencil, Plus, Search } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorState } from '../ui/ErrorState';
import { missingFields, missingMessage } from '../../lib/missingFields';
import { Drawer } from '../ui/Drawer';
import { Field } from '../ui/Field';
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

export function breakdown(e: Estimate) {
  const adjustments = [['hiệu ứng', e.effect], ['tầm', e.range], ['hiệu lực', e.duration], ['hồi chiêu', e.cooldown], ['điều kiện', -e.condition]] as const;
  return ['Điểm ban đầu ' + formatNumber(e.basic), ...adjustments.filter(([, n]) => n).map(([label, n]) => label + ' ' + (n > 0 ? '+' : '') + formatNumber(n)),
    e.raw > e.suggested ? 'Giới hạn ' + formatNumber(e.suggested) : ''].filter(Boolean).join(' · ');
}

export function HeroWorkshop({ tab, tabs, writable }: { tab: string; tabs: ReactNode; writable: boolean }) {
  const resource = useWorkshop();
  const sync = useCatalogStatus();
  const [params] = useSearchParams();
  const [missingOnly, setMissingOnly] = useState(params.get('missing') === '1');
  const [filter, setFilter] = useState(params.get('query') ?? '');
  const [edit, setEdit] = useState<Partial<Trait> | null>(null);
  const { data } = resource;
  if (resource.error) return <Card title={tab} tabs={tabs}><ErrorState error={resource.error} onRetry={resource.reload} /></Card>;
  if (!data) return <Card title={tab} tabs={tabs}><p role="status">Đang tải danh mục…</p></Card>;
  const sp = tab === 'Bảng điểm đội hình';
  const trait = tab === 'Nội tại tướng';
  const matches = (s: string) => s.toLowerCase().includes(filter.trim().toLowerCase());
  const visibleHeroes = sp ? data.heroes.filter(h =>
    (!missingOnly || (h.isEnabled && !h.hasModel)) && matches([h.name, h.classCode, classLabel(h.classCode)].join(' '))
  ) : [];
  return <Card title={tab} tabs={tabs} description={sp && 'Tối đa ' + formatNumber(data.maximum) + ' điểm đội hình (SP). SP mới áp dụng sau khi phát hành phiên bản.'}
    filters={<div className="relative">
      <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
      <input className="input pl-8" type="search" aria-label="Tìm trong danh mục" placeholder="Tìm theo tên, mã hoặc loại quân" value={filter} onChange={e => setFilter(e.target.value)} />
    </div>}
    actions={!sp && writable && <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEdit({})}>Thêm {trait ? 'nội tại' : 'nhân vật'}</Button>}>
    {sp && <label className="mb-3 flex items-center gap-2 text-sm">
      <input type="checkbox" checked={missingOnly} onChange={e => setMissingOnly(e.target.checked)} />
      Chỉ hiện tướng đang bật thiếu mô hình
    </label>}
    <div className="table-scroll">
    {sp ? <table className="data-table"><thead><tr><th>Tướng</th><th>Đang soạn</th><th>Điểm đội hình đã phát hành</th><th>Theo công thức</th><th>Cách tính</th></tr></thead>
      <tbody>{!visibleHeroes.length && <tr><td colSpan={5}>Không có tướng phù hợp với bộ lọc.</td></tr>}
        {visibleHeroes.map(h => <tr key={h.id}>
        <td>{h.name}<CatalogBadge kind="hero" id={h.id} /><div className="text-xs text-ink-muted">{classLabel(h.classCode)}</div></td>
        <td>{formatNumber(h.setupPoints)} điểm đội hình · {!h.hasModel ? 'Thiếu mô hình' : !h.isEnabled ? 'Đã tắt' : 'Đã bật'}</td><td>{h.publishedSp == null ? 'Chưa phát hành' : formatNumber(h.publishedSp)}</td>
        <td className={h.estimate && h.estimate.suggested !== h.setupPoints ? 'text-gold-500' : ''}>{formatNumber(h.estimate?.suggested)}</td>
        <td>{h.estimate ? breakdown(h.estimate) : 'Chưa có công thức'}</td></tr>)}</tbody></table>
    : <table className="data-table"><thead><tr><th>Tên</th><th>{trait ? 'Cơ chế' : 'Tiểu sử'}</th><th>Tướng đang dùng</th>{writable && <th>Thao tác</th>}</tr></thead>
      <tbody>{(trait ? data.traits : data.characters).map((item: Partial<Trait> & Entry) => {
        const template = data.templates.find(t => t.key === item.implementationKey);
        const used = data.heroes.filter(h => (trait ? h.traitId : h.characterId) === item.id);
        if (!matches([item.name, item.code, template?.classCode, item.implementationKey, ...used.map(h => h.name + ' ' + classLabel(h.classCode))].join(' '))) return null;
        return <tr key={item.id}><td>{item.name}{trait && <CatalogBadge kind="trait" id={item.id} />}</td>
          <td className="max-w-sm"><div className="line-clamp-2">{trait ? template?.label ?? item.implementationKey : item.description ?? '—'}</div>{template && classLabel(template.classCode)}</td>
          <td>{used.map(h => h.name + ' · ' + classLabel(h.classCode)).join(', ') || 'Chưa gán cho tướng'}</td>
          {writable && <td><div className="-ml-2 flex gap-0.5"><Button variant="secondary" title="Sửa" icon={<Pencil size={16} />} onClick={() => setEdit(item)} />
          {trait && template && <Button variant="ghost" title="Sao chép" icon={<Copy size={16} />} onClick={() => setEdit({ implementationKey: item.implementationKey, parameters: item.parameters, description: item.description })} />}</div></td>}</tr>;
      })}</tbody></table>}
    </div>
    {edit && writable && <Editor item={edit} trait={trait} data={data} close={() => setEdit(null)} reload={() => { resource.reload(); sync.reload(); }} />}
  </Card>;
}

function Editor({ item, trait, data, close, reload }: {
  item: Partial<Trait>; trait: boolean; data: Workshop; close: () => void; reload: () => void;
}) {
  const { notify } = useToast();
  const [key, setKey] = useState(item.implementationKey ?? data.templates[0]?.key);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [dirty, setDirty] = useState(false);
  const [remove, setRemove] = useState(false);
  const template = data.templates.find(t => t.key === key);
  const used = !!item.id && data.heroes.some(h => (trait ? h.traitId : h.characterId) === item.id);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (missingFields()) return setFailure(missingMessage);
    if (!event.currentTarget.reportValidity()) return;
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? '').trim();
    const path = trait ? '/admin/hero-traits' : '/admin/characters';
    const reason = text('reason');
    const body = { name: text('name'), code: text('code'), description: text('description'), reason,
      ...(trait && { implementationKey: key, revision: item.revision, values: Object.fromEntries(
        (template?.fields ?? []).map(f => [f.key, Number(text(f.key))])) }) };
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
  return <Drawer open guard dirty={dirty} busy={busy} title={(item.id ? 'Sửa ' : 'Thêm ') + (trait ? 'nội tại tướng' : 'nhân vật lịch sử')} onClose={close}
    footer={requestClose => <div className="flex justify-end gap-2">
      {item.id && !used && !remove && <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => setRemove(true)}>Xóa</Button>}
      <Button variant="ghost" disabled={busy} onClick={remove ? () => setRemove(false) : requestClose}>{remove ? 'Quay lại' : 'Hủy'}</Button>
      <Button variant={remove ? 'danger' : 'primary'} type="submit" form="workshop-editor" loading={busy} disabled={!remove && trait && !template}>{remove ? 'Xác nhận xóa' : 'Lưu'}</Button>
    </div>}>
    <form id="workshop-editor" noValidate onChange={event => {
      const inputs = event.currentTarget.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input,textarea,select');
      setDirty([...inputs].some(input => input instanceof HTMLSelectElement
        ? input.value !== (item.implementationKey ?? data.templates[0]?.key)
        : input.value !== input.defaultValue));
      setFailure('');
    }} className="space-y-4" onSubmit={submit}>
      <fieldset hidden={remove} disabled={remove || busy} className="space-y-4">
        {trait && used && <p className="text-sm text-gold-400">Nếu đổi phạm vi, thời gian hiệu lực hoặc hồi chiêu, hệ thống sẽ tính lại điểm đội hình và thay thế cả điểm đã nhập tay. Đổi tên hoặc mô tả vẫn giữ điểm cũ.</p>}
        <Field label="Mã" required>{props => <input {...props} className="input" name="code" pattern="[A-Za-z0-9_\-]+" title="Chỉ dùng chữ không dấu, số, gạch ngang và gạch dưới." maxLength={80} defaultValue={item.code} readOnly={!!item.id} />}</Field>
        <Field label="Tên" required>{props => <input {...props} className="input" name="name" maxLength={120} defaultValue={item.name} />}</Field>
        {trait && <>
          <Field label="Cơ chế" required hint={`Mã hiệu ứng · ${key}`}>{props => <select {...props} className="input" disabled={!!item.id} value={key} onChange={e => setKey(e.target.value)}>
            {data.templates.map(t => <option value={t.key} key={t.key}>{classLabel(t.classCode)} · {t.label}</option>)}
          </select>}</Field>
          {template?.fields.length ? template.fields.map(f => <Field key={key + f.key} label={`${f.label} · ${formatNumber(f.min)}–${formatNumber(f.max)}`} required>
            {props => <input {...props} className="input" name={f.key} type="number" step={1} min={f.min} max={f.max}
              defaultValue={(item.implementationKey === key ? item.parameters?.[f.key] : undefined) ?? f.defaultValue} />}</Field>)
            : <p className="text-sm">Cơ chế này có luật cố định.</p>}
        </>}
        <Field label={trait ? 'Mô tả' : 'Tiểu sử'}>{props => <textarea {...props} className="input" name="description" rows={5} defaultValue={item.description ?? ''} />}</Field>
      </fieldset>
      {remove && <p role="alert">Xóa “{item.name}”? Thao tác này không thể hoàn tác.</p>}
      <Field label="Lý do thay đổi" required>{props => <textarea {...props} name="reason" className="input min-h-20" maxLength={500} />}</Field>
      {failure && <p role="alert" className="text-danger">{failure}</p>}
    </form>
  </Drawer>;
}
