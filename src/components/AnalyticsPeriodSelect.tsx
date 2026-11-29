import type { AnalyticsPeriod } from '../lib/analyticsPeriod';

export function AnalyticsPeriodSelect({ value, onChange }: { value: AnalyticsPeriod; onChange: (value: AnalyticsPeriod) => void }) {
  return <label className="flex items-center gap-2 text-sm text-ink-muted">Thời gian
    <select aria-label="Khoảng thời gian thống kê" className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-ink"
      value={value} onChange={event => onChange(event.target.value as AnalyticsPeriod)}>
      <option value="7">7 ngày qua</option><option value="30">30 ngày qua</option>
      <option value="90">90 ngày qua</option><option value="all">Toàn bộ</option>
    </select>
  </label>;
}
