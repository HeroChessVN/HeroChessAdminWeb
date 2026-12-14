import { useState } from 'react';
import { Save, X } from 'lucide-react';
import { validCoin } from '../../lib/format';
import { api } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { ErrorState } from '../ui/ErrorState';
import { DEFAULT_CLASS_CODE } from '../../lib/chessClasses';
import type { AdminHeroDto, AdminHeroUpdateRequest, AdminHeroUpsertRequest, ChessClassDto } from '../../lib/types';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Drawer } from '../ui/Drawer';
import { useToast } from '../ui/Toast';

interface HeroFormProps {
  hero: AdminHeroDto | null;
  // Lớp quân lấy nguyên từ DB (hero_chess.chess_class) — parent tải và truyền vào.
  classes: ChessClassDto[];
  onClose: () => void;
  onSaved: () => void;
}

interface FormState {
  code: string;
  name: string;
  classCode: string;
  characterId: string;
  setupPoints: string;
  coinPrice: string;
  isEnabled: boolean;
  isInShop: boolean;
  isStarter: boolean;
  assetKey: string;
  description: string;
  reason: string;
}

const blank: FormState = {
  code: '',
  name: '',
  classCode: DEFAULT_CLASS_CODE,
  characterId: '',
  setupPoints: '1',
  coinPrice: '0',
  isEnabled: false,
  isInShop: false,
  isStarter: false,
  assetKey: '',
  description: '',
  reason: ''
};

export function HeroForm({ hero, classes, onClose, onSaved }: HeroFormProps) {
  const { notify } = useToast();
  const options = useResource<{ characters: { id: string; code: string; name: string }[]; modelKeys: string[]; setupPointsMaximum: number }>(signal => api.get('/admin/hero-options', signal), []);
  const maximumSp = options.data?.setupPointsMaximum;
  const [form, setForm] = useState<FormState>(() =>
    hero
      ? {
          code: hero.code,
          name: hero.name,
          classCode: hero.classCode,
          characterId: hero.characterId ?? '',
          setupPoints: String(hero.setupPoints),
          coinPrice: hero.coinPrice,
          isEnabled: hero.isEnabled,
          isInShop: hero.isInShop,
          isStarter: hero.isStarter,
          assetKey: hero.assetKey ?? '',
          description: hero.description ?? '',
          reason: ''
        }
      : blank
  );
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm(current => ({ ...current, [key]: value }));

  const validate = (): boolean => {
    const next: Partial<Record<keyof FormState, string>> = {};
    const name = form.name.trim();
    if (!name) next.name = 'Bắt buộc có tên hiển thị.';
    else if (name.length > 120) next.name = 'Tối đa 120 ký tự.';

    const code = form.code.trim();
    if (code && (!/^[A-Za-z0-9_-]{1,80}$/.test(code))) next.code = 'Chỉ chữ, số, "-" và "_" (tối đa 80 ký tự).';

    if (!validCoin(form.coinPrice)) next.coinPrice = 'Giá phải là số nguyên từ 0 đến 9.223.372.036.854.775.807 Xu.';
    if (!/^\d+$/.test(form.setupPoints)) next.setupPoints = 'Điểm đội hình phải là số nguyên không âm.';
    else if (form.classCode !== 'GENERAL' && Number(form.setupPoints) < 1)
      next.setupPoints = 'Chỉ hero lớp Tướng quân (GENERAL) mới được có 0 điểm setup; lớp khác cần tối thiểu 1.';
    if (form.classCode !== 'SOLDIER' && !form.characterId) next.characterId = 'Hãy chọn nhân vật lịch sử.';
    if (maximumSp === undefined) next.setupPoints = 'Chưa tải được giới hạn SP. Hãy tải lại dữ liệu form.';
    else if (Number(form.setupPoints) > maximumSp) next.setupPoints = `Điểm đội hình tối đa ${maximumSp} SP theo cấu hình hiện hành.`;
    if (form.reason.trim().length === 0) next.reason = 'Bắt buộc có lý do.';
    if (form.reason.trim().length > 500) next.reason = 'Tối đa 500 ký tự.';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      if (hero) {
        // Sửa: chỉ gửi trường thay đổi — null nghĩa là giữ nguyên theo AdminHeroUpdateRequest.
        const payload: AdminHeroUpdateRequest = {
          name: form.name.trim(),
          isEnabled: form.isEnabled,
          setupPoints: Number(form.setupPoints),
          isStarter: form.isStarter,
          isInShop: form.isInShop,
          characterId: form.characterId || null,
          assetKey: form.assetKey.trim(),
          description: form.description.trim(),
          reason: form.reason.trim() || null
        };
        await api.patch(`/admin/heroes/${hero.id}`, payload);
        notify(`Đã cập nhật hero ${form.name.trim()}.`);
      } else {
        const payload: AdminHeroUpsertRequest = {
          code: form.code.trim() || null,
          name: form.name.trim(),
          classCode: form.classCode,
          characterId: form.characterId || null,
          setupPoints: Number(form.setupPoints),
          coinPrice: form.coinPrice,
          isEnabled: form.isEnabled,
          isInShop: form.isInShop,
          isStarter: form.isStarter,
          assetKey: form.assetKey.trim(),
          description: form.description.trim(),
          reason: form.reason.trim() || null
        };
        const created = await api.post<AdminHeroDto>('/admin/heroes', payload);
        notify(`Đã tạo hero ${created.name} (${created.code}).`);
      }
      onSaved();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không lưu được hero.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      title={hero ? `Sửa hero ${hero.name}` : 'Tạo hero mới'}
      subtitle={hero ? hero.code : 'Để trống mã để backend tự sinh mã ngẫu nhiên.'}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" icon={<X size={15} />} onClick={onClose} disabled={saving}>
            Hủy
          </Button>
          <Button variant="primary" icon={<Save size={15} />} onClick={submit} loading={saving} disabled={options.loading || !!options.error || maximumSp === undefined}>
            {hero ? 'Lưu thay đổi' : 'Tạo hero'}
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        {!hero && (
          <Field label="Mã hero" hint="Tùy chọn. Chỉ chữ, số, '-' và '_'." error={errors.code}>
            {props => <input {...props} className="input font-mono" value={form.code} onChange={event => set('code', event.target.value)} />}
          </Field>
        )}

        <Field label="Tên hiển thị" required error={errors.name}>
          {props => <input {...props} className="input" value={form.name} onChange={event => set('name', event.target.value)} />}
        </Field>

        {!!options.error && <ErrorState error={options.error} onRetry={options.reload} />}
        <Field label="Nhân vật lịch sử" required={form.classCode !== 'SOLDIER'} error={errors.characterId} hint="Các biến thể của cùng một nhân vật phải dùng chung nhân vật lịch sử; không được xếp cùng đội hình.">
          {props => <select {...props} className="input" value={form.characterId} disabled={options.loading || !!hero?.characterId} onChange={e => set('characterId', e.target.value)}>
            <option value="">{options.loading ? 'Đang tải…' : 'Chọn nhân vật (Tốt có thể để trống)'}</option>
            {options.data?.characters.map(c => <option key={c.id} value={c.id}>{c.name} · {c.code}</option>)}
          </select>}
        </Field>
        <Field label="Lớp quân" required error={errors.classCode} hint={hero ? 'Lớp quân cố định sau khi tạo.' : 'Chọn đúng vai trò của biến thể hero.'}>
          {props => <select {...props} className="input" value={form.classCode} disabled={!!hero} onChange={e => {
            const selected = classes.find(c => c.code === e.target.value);
            setForm(current => ({ ...current, classCode: e.target.value, setupPoints: String(selected?.baseSp ?? 1), characterId: e.target.value === 'SOLDIER' ? '' : current.characterId }));
          }}>{classes.map(c => <option key={c.code} value={c.code}>{c.nameVi}</option>)}</select>}
        </Field>
        <Field label="Điểm đội hình" required error={errors.setupPoints} hint={`Tối đa ${maximumSp ?? "…"} SP. Sau khi có phiên bản luật, thay đổi catalog cần nhập vào bản nháp và phát hành mới áp dụng cho trận mới.`}>
          {props => <input {...props} type="number" min={form.classCode === 'GENERAL' ? 0 : 1} max={maximumSp} step="1" className="input tabular-nums" value={form.setupPoints} onChange={e => set('setupPoints', e.target.value)} />}
        </Field>
        {hero && Number(form.setupPoints) !== hero.setupPoints && <p role="status" className="rounded border border-gold-600/40 p-3 text-sm text-gold-400">SP: {hero.setupPoints} → {form.setupPoints}. Người chơi có thể cần sắp xếp lại đội hình.</p>}
        <Field label="Giá coin" required error={errors.coinPrice} hint="Số nguyên. Giá được sửa ở màn Cửa hàng sau khi tạo.">
          {props => <input {...props} className="input tabular-nums" value={form.coinPrice} readOnly={Boolean(hero)} disabled={Boolean(hero)} onChange={event => set('coinPrice', event.target.value)} />}
        </Field>

        <p className="text-xs text-ink-muted">Cấp ban đầu áp dụng cho tài khoản đăng ký sau khi lưu. Niêm yết là cấu hình cửa hàng. Khi Hero bị vô hiệu hóa, người chơi không thể chọn Hero đó cho đội hình mới.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.isEnabled} onChange={event => set('isEnabled', event.target.checked)} />
            Cho phép sử dụng trong đội hình
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.isInShop} onChange={event => set('isInShop', event.target.checked)} />
            Niêm yết trong cửa hàng
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.isStarter} onChange={event => set('isStarter', event.target.checked)} />
            Cấp Hero khi đăng ký
          </label>
        </div>

        <Field label="Asset key / Model" hint="Chọn model đã đóng gói trong Unity. Hero mới mặc định chưa khả dụng. Model phải có trong bản Unity và danh sách model của hệ thống trước khi kích hoạt.">
          {props => <input {...props} list="hero-model-keys" className="input font-mono" value={form.assetKey} onChange={event => set('assetKey', event.target.value)} />}
        </Field>

        <datalist id="hero-model-keys">{options.data?.modelKeys.map(key => <option key={key} value={key} />)}</datalist>
        <Field label="Mô tả" hint="Để trống rồi lưu để xóa mô tả hiện tại.">
          {props => <textarea {...props} className="input min-h-24" value={form.description} onChange={event => set('description', event.target.value)} />}
        </Field>

        <Field label="Lý do" required error={errors.reason} hint="Bắt buộc khi tạo hoặc sửa. Tối đa 500 ký tự.">
          {props => <textarea {...props} className="input min-h-20" value={form.reason} onChange={event => set('reason', event.target.value)} />}
        </Field>
      </form>
    </Drawer>
  );
}
