import { Card } from '../ui/Card';
import type { Policy, Release } from '../../lib/releaseEditor';
import { gameReleaseIssues, ruleLabels as labels } from '../../lib/gameReleases';
type Props = { editing: Release; change: (update: (row: Release) => Release) => void };
export function Overview({ editing, change }: Props) {
  return (
    <Card title="Thông tin cập nhật" description="Nội dung người chơi sẽ thấy sau khi phát hành.">
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="field-label">
          Tiêu đề cập nhật
          <input
            className="input mt-1 w-full"
            required
            maxLength={160}
            value={editing.release.changelogTitle}
            onChange={(e) => change((x) => ({ ...x, release: { ...x.release, changelogTitle: e.target.value } }))}
          />
        </label>
        <label className="field-label">
          Phiên bản trò chơi tối thiểu
          <input
            className="input mt-1 w-full"
            required
            maxLength={80}
            value={editing.release.minClientVersion}
            onChange={(e) =>
              change((x) => ({ ...x, release: { ...x.release, minClientVersion: e.target.value } }))
            }
          />
        </label>
        <label className="field-label sm:col-span-2">
          Nội dung người chơi sẽ thấy
          <textarea
            className="input mt-1 w-full"
            rows={5}
            required
            maxLength={10000}
            value={editing.release.changelogBody}
            onChange={(e) => change((x) => ({ ...x, release: { ...x.release, changelogBody: e.target.value } }))}
          />
        </label>
      </div>
    </Card>
  );
}
export function RuleFields({
  editing,
  change,
  title,
  keys,
  current,
  ranges,
  errors,
  kFactors
}: Props & {
  title: string;
  keys: string[];
  current?: Release['release'];
  ranges?: Record<string, Policy>;
  errors: Record<string, string>;
  kFactors: number[];
}) {
  return (
    <Card
      title={title}
      description={
        title === 'Đội hình'
          ? 'Mỗi đội có 1 Tướng và 2 Sĩ cố định. Chỉ Tốt được lặp. Xe ở hàng 1–2, Pháo, Mã và Tượng ở hàng 1–3, Tốt ở hàng 4. Trong Ranked và phòng riêng, Đen đi trước khi dùng ít hơn Đỏ trên 3 SP.'
          : title === 'Xếp hạng'
            ? 'Hệ số K quyết định mức thay đổi điểm sau trận. Giá trị cho phép gồm ' + kFactors.join(', ') + '.'
            : 'Giá trị mới áp dụng cho các trận tạo sau khi phát hành.'
      }
    >
      <div className="hidden grid-cols-4 gap-3 border-b border-border pb-2 text-xs font-semibold text-ink-muted md:grid">
        <span className="col-span-2">Thông số</span>
        <span>Đang áp dụng</span>
        <span>Phiên bản này</span>
      </div>
      {keys
        .filter((k) => k in editing.release.configuration)
        .map((key) => {
          const value = editing.release.configuration[key]!,
            old = current?.configuration[key],
            p = ranges?.[key],
            label = labels[key] ?? key;
          const error = errors[key] && gameReleaseIssues({ [key]: errors[key] }, labels)[0];
          return (
            <div
              key={key}
              className="grid grid-cols-2 items-center gap-3 border-b border-border py-3 last:border-0 md:grid-cols-4"
            >
              <div className="col-span-2">
                <label htmlFor={'rule-' + key} className="font-medium text-ink">
                  {label}
                </label>
                {p && (
                  <p className="text-xs text-ink-muted" id={'range-' + key}>
                    Từ {p.minimum} đến {p.maximum} · Bước {p.step}
                  </p>
                )}
              </div>
              <span className="tabular-nums text-ink-muted">
                <span className="md:hidden">Hiện tại </span>
                {old ?? '—'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={'rule-' + key}
                  aria-describedby={'range-' + key}
                  aria-invalid={!!error}
                  className="input w-24 max-w-full tabular-nums"
                  type="number"
                  min={p?.minimum}
                  max={p?.maximum}
                  step={p?.step ?? 1}
                  required
                  value={Number.isNaN(value) ? '' : value}
                  onChange={(e) =>
                    change((x) => ({
                      ...x,
                      release: {
                        ...x.release,
                        configuration: { ...x.release.configuration, [key]: e.target.valueAsNumber }
                      }
                    }))
                  }
                />
                {old != null && value !== old && Number.isFinite(value) && (
                  <strong className="text-sm text-gold-400">
                    {value > old ? '+' : ''}
                    {value - old}
                  </strong>
                )}
              </div>
              {error && (
                <p role="alert" className="col-span-full text-sm text-danger">
                  {error}
                </p>
              )}
            </div>
          );
        })}
    </Card>
  );
}
