import { IntegerInput } from '../ui/IntegerInput';
import { useState } from 'react';
import { useWorkshop } from './HeroWorkshop';
import { Save, X } from 'lucide-react';
import { formatNumber, formatCoin, validHeroPrice, heroPriceHint } from '../../lib/format';
import { api, ApiError } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { ErrorState } from '../ui/ErrorState';
import { DEFAULT_CLASS_CODE } from '../../lib/chessClasses';
import type { AdminHeroDto, AdminHeroUpdateRequest, AdminHeroUpsertRequest, ChessClassDto } from '../../lib/types';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Drawer } from '../ui/Drawer';
import { useToast } from '../ui/Toast';

interface HeroFormProps {
  canEditPrice: boolean;
  hero: AdminHeroDto | null;
  // Loại quân lấy nguyên từ DB (hero_chess.chess_class) — parent tải và truyền vào.
  classes: ChessClassDto[];
  onClose: () => void;
  onSaved: () => void;
}

interface FormState {
  code: string;
  name: string;
  classCode: string;
  characterId: string;
  traitId: string;
  setupPoints: string | null;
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
  traitId: '',
  setupPoints: null,
  coinPrice: '0',
  isEnabled: false,
  isInShop: false,
  isStarter: false,
  assetKey: '',
  description: '',
  reason: ''
};

export function HeroForm({ hero, canEditPrice, classes, onClose, onSaved }: HeroFormProps) {
  const { notify } = useToast();
  const options = useResource<{ characters: { id: string; code: string; name: string }[]; modelKeys: string[]; setupPointsMaximum: number }>(signal => api.get('/admin/hero-options', signal), []);
  const catalog = useWorkshop();
  const maximumSp = options.data?.setupPointsMaximum;
  const [initial] = useState<FormState>(() =>
    hero
      ? {
          code: hero.code,
          name: hero.name,
          classCode: hero.classCode,
          traitId: hero.traitId ?? '',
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
  const [form, setForm] = useState(initial);
  const dirty = (Object.keys(initial) as (keyof FormState)[]).some(key => form[key] !== initial[key]);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(current => ({ ...current, [key]: value }));
    setErrors(current => ({ ...current, [key]: undefined }));
  };

  const traits = catalog.data?.traits.filter(t => t.id === hero?.traitId ||
    (!t.heroId && catalog.data?.templates.some(m => m.key === t.implementationKey && m.classCode === form.classCode)));
  const suggestion = form.traitId ? traits?.find(t => t.id === form.traitId)?.estimate?.suggested
    : catalog.data?.baseSp[form.classCode];
  const automatic = suggestion != null && maximumSp != null ? Math.min(suggestion, maximumSp) : undefined;
  const points = form.setupPoints ?? String(automatic ?? '');
  const traitChanged = !!hero && (hero.traitId ?? '') !== form.traitId;
  // Khi chọn cơ chế mới, BE tính lại theo tham số mới nhất. Chỉ gửi giá cụ thể nếu ghi đè.
  const submittedSp = form.setupPoints === null && (!hero || traitChanged) ? null : Number(points);

  const priceLocked = !canEditPrice;
  const priceChanged = !priceLocked && form.coinPrice !== hero?.coinPrice;
  const validate = (): boolean => {
    const next: Partial<Record<keyof FormState, string>> = {};
    const name = form.name.trim();
    if (!name) next.name = 'Nhập tên hiển thị của tướng.';
    else if (name.length > 120) next.name = 'Tối đa 120 ký tự.';

    const code = form.code.trim();
    if (code && (!/^[A-Za-z0-9_-]{1,80}$/.test(code))) next.code = 'Chỉ chữ, số, "-" và "_" (tối đa 80 ký tự).';

    if (priceChanged && !validHeroPrice(form.coinPrice)) next.coinPrice = heroPriceHint;
    if (!/^\d+$/.test(points)) next.setupPoints = 'Điểm đội hình phải là số nguyên không âm.';
    else if (form.classCode !== 'GENERAL' && Number(points) < 1)
      next.setupPoints = 'Chỉ quân Tướng được phép có 0 điểm đội hình. Các loại quân khác cần ít nhất 1 điểm.';
    if (form.classCode !== 'SOLDIER' && !form.characterId) next.characterId = 'Hãy chọn nhân vật lịch sử.';
    if (maximumSp === undefined) next.setupPoints = 'Chưa tải được giới hạn điểm đội hình. Hãy tải lại dữ liệu biểu mẫu.';
    else if (Number(points) > maximumSp) next.setupPoints = `Tối đa ${formatNumber(maximumSp)} điểm đội hình theo luật đang áp dụng.`;
    if (form.reason.trim().length === 0) next.reason = 'Bắt buộc có lý do.';
    if (form.reason.trim().length > 500) next.reason = 'Tối đa 500 ký tự.';

    setErrors(next);
    if (Object.keys(next).length) requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="dialog"] [aria-invalid="true"]')?.focus());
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
          coinPrice: priceChanged ? form.coinPrice : undefined,
          clearTrait: !!hero.traitId && !form.traitId,
          name: form.name.trim(),
          isEnabled: form.isEnabled,
          setupPoints: !traitChanged && Number(points) === hero.setupPoints ? undefined : submittedSp,
          isStarter: form.isStarter,
          isInShop: priceLocked ? undefined : form.isInShop,
          characterId: form.characterId || null,
          traitId: traitChanged ? form.traitId || null : undefined,
          assetKey: form.assetKey.trim(),
          description: form.description.trim(),
          reason: form.reason.trim() || null
        };
        await api.patch(`/admin/heroes/${hero.id}`, payload);
        notify(`Đã cập nhật tướng ${form.name.trim()}.`);
      } else {
        const payload: AdminHeroUpsertRequest = {
          code: form.code.trim() || null,
          name: form.name.trim(),
          classCode: form.classCode,
          characterId: form.characterId || null,
          traitId: form.traitId || null,
          setupPoints: submittedSp,
          coinPrice: priceLocked ? undefined : form.coinPrice,
          isEnabled: form.isEnabled,
          isInShop: priceLocked ? undefined : form.isInShop,
          isStarter: form.isStarter,
          assetKey: form.assetKey.trim(),
          description: form.description.trim(),
          reason: form.reason.trim() || null
        };
        const created = await api.post<AdminHeroDto>('/admin/heroes', payload);
        notify(`Đã tạo tướng ${created.name} (${created.code}).`);
      }
      onSaved();
    } catch (cause) {
      if (cause instanceof ApiError) {
        const fields: Record<string, keyof FormState> = {
          HERO_CODE_EXISTS: 'code', HERO_MODEL_REQUIRED: 'assetKey', INVALID_SETUP_POINTS: 'setupPoints',
          HERO_PRICE_TOO_HIGH: 'coinPrice', INVALID_COIN_PRICE: 'coinPrice', CHARACTER_REQUIRED: 'characterId',
          TRAIT_IN_USE: 'traitId'
        };
        const field = fields[cause.code ?? ''];
        if (field) {
          setErrors({ [field]: cause.explanation });
          requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="dialog"]:not([inert]) [aria-invalid="true"]')?.focus());
        }
      }
      notify(cause instanceof Error ? cause.message : 'Không lưu được tướng.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      guard dirty={dirty}
      busy={saving}
      title={hero ? `Sửa tướng ${hero.name}` : 'Tạo tướng mới'}
      subtitle={hero ? hero.code : 'Để trống mã để hệ thống tự sinh mã ngẫu nhiên.'}
      onClose={onClose}
      footer={requestClose =>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" icon={<X size={15} />} onClick={requestClose} disabled={saving}>
            Hủy
          </Button>
          <Button variant="primary" icon={<Save size={15} />} onClick={submit} loading={saving} disabled={options.loading || !!options.error || !catalog.data || maximumSp === undefined}>
            {hero ? 'Lưu thay đổi' : 'Tạo tướng'}
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        {!hero && (
          <Field label="Mã tướng" hint="Tùy chọn. Chỉ chữ, số, '-' và '_'." error={errors.code}>
            {props => <input {...props} className="input font-mono" value={form.code} onChange={event => set('code', event.target.value)} />}
          </Field>
        )}

        <Field label="Tên hiển thị" required error={errors.name}>
          {props => <input {...props} className="input" value={form.name} onChange={event => set('name', event.target.value)} />}
        </Field>

        {!!options.error && <ErrorState error={options.error} onRetry={options.reload} />}
        <Field label="Nhân vật lịch sử" required={form.classCode !== 'SOLDIER'} error={errors.characterId} hint="Nếu tạo nhiều phiên bản của cùng một nhân vật, hãy chọn cùng tên nhân vật lịch sử. Người chơi không thể xếp các phiên bản đó vào cùng đội hình.">
          {props => <select {...props} className="input" value={form.characterId} disabled={options.loading || !!hero?.characterId} onChange={e => set('characterId', e.target.value)}>
            <option value="">{options.loading ? 'Đang tải…' : 'Chọn nhân vật (Tốt có thể để trống)'}</option>
            {options.data?.characters.map(c => <option key={c.id} value={c.id}>{c.name} · {c.code}</option>)}
          </select>}
        </Field>
        <Field label="Loại quân" required error={errors.classCode} hint={hero ? 'Sau khi tạo tướng, bạn không thể đổi loại quân.' : 'Chọn đúng vai trò của biến thể tướng.'}>
          {props => <select {...props} className="input" value={form.classCode} disabled={!!hero} onChange={e => {
            const classCode = e.target.value;
            setErrors(current => ({ ...current, classCode: undefined, traitId: undefined, setupPoints: undefined, characterId: undefined }));
            setForm(current => ({ ...current, classCode, traitId: '', setupPoints: null, characterId: classCode === 'SOLDIER' ? '' : current.characterId }));
          }}>{classes.map(c => <option key={c.code} value={c.code}>{c.nameVi}</option>)}</select>}
        </Field>
        {!!catalog.error && <ErrorState error={catalog.error} onRetry={catalog.reload} />}
        <Field label="Nội tại tướng" error={errors.traitId} hint="Danh sách gồm nội tại đang dùng và các nội tại còn trống của cùng loại quân. Chọn “Không có” để gỡ nội tại.">
          {props => <select {...props} className="input" disabled={!catalog.data} value={form.traitId} onChange={e => { setForm({ ...form, traitId: e.target.value, setupPoints: null }); setErrors(current => ({ ...current, traitId: undefined, setupPoints: undefined })); }}>
            <option value="">Không có</option>
            {traits?.map(t => <option key={t.id} value={t.id}>{t.name} · {t.code}</option>)}
          </select>}
        </Field>
        {automatic != null && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
          <span>Theo công thức · {formatNumber(automatic)} điểm đội hình</span>
          {Number(points) !== automatic && <Button type="button" variant="secondary" onClick={() => set('setupPoints', null)}>Dùng mức tự động</Button>}
        </div>}
        <Field label="Điểm đội hình" required error={errors.setupPoints} hint={`Tối đa ${formatNumber(maximumSp)} điểm đội hình. Đổi loại quân hoặc nội tại sẽ tính lại điểm đội hình. Có thể nhập mức khác và ghi lý do. Sao chép danh mục vào bản nháp ở trang Phiên bản luật rồi phát hành để áp dụng cho trận mới.`}>
          {props => <input {...props} type="number" min={form.classCode === 'GENERAL' ? 0 : 1} max={maximumSp} step="1" className="input tabular-nums" value={points} onChange={e => set('setupPoints', e.target.value)} />}
        </Field>
        {hero && Number(points) !== hero.setupPoints && <p role="status" className="rounded border border-gold-600/40 p-3 text-sm text-gold-400">Điểm đội hình: {formatNumber(hero.setupPoints)} → {formatCoin(points)}. Người chơi có thể cần sắp xếp lại đội hình.</p>}
        <Field label="Giá bán (xu)" required={!priceLocked} error={errors.coinPrice} hint={priceLocked ? 'Cần quyền quản lý cửa hàng để đặt giá hoặc thay đổi trạng thái bán.' : heroPriceHint}>
          {props => <IntegerInput {...props} className="input tabular-nums" value={form.coinPrice} disabled={priceLocked} onValueChange={nextValue => set('coinPrice', nextValue)} />}
        </Field>

        <p className="text-xs text-ink-muted">Nếu chưa có mô hình, hãy tắt tướng trước khi lưu. Khi có mô hình, bật tướng, sao chép danh mục vào bản nháp luật rồi phát hành để người chơi sử dụng.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-3">
          <label className="flex items-center gap-2 whitespace-nowrap text-sm text-ink">
            <input type="checkbox" checked={form.isEnabled} onChange={event => set('isEnabled', event.target.checked)} />
            Cho phép sử dụng trong đội hình
          </label>
          <label className="flex items-center gap-2 whitespace-nowrap text-sm text-ink">
            <input type="checkbox" disabled={priceLocked} checked={form.isInShop} onChange={event => set('isInShop', event.target.checked)} />
            Hiển thị trong cửa hàng
          </label>
          <label className="flex items-center gap-2 whitespace-nowrap text-sm text-ink">
            <input type="checkbox" checked={form.isStarter} onChange={event => set('isStarter', event.target.checked)} />
            Cấp tướng khi đăng ký
          </label>
        </div>
        {form.isStarter && <p className="text-sm text-ink">Với luật đội hình phiên bản 2, khi Hero được bật và có trong bản phát hành, người chơi cũ còn thiếu cũng được cấp. Tắt tùy chọn này sẽ giữ nguyên các Hero đã cấp.</p>}

        <Field label="Mã mô hình tướng" error={errors.assetKey} hint="Chọn mô hình đã có trong bản trò chơi và danh sách mô hình của hệ thống. Nếu chưa có mô hình, bỏ chọn “Cho phép sử dụng trong đội hình” để lưu.">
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
