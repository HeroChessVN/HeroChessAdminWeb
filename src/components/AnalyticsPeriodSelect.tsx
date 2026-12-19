import type { AnalyticsPeriod } from '../lib/analyticsPeriod';

export function AnalyticsPeriodSelect({ value, onChange }: { value: AnalyticsPeriod; onChange: (value: AnalyticsPeriod) => void }) {
  return <div className="flex flex-wrap gap-1 rounded-lg bg-[#f6eddd] p-1" role="group" aria-label="Khoảng thời gian thống kê">
    {(['30', '7', '90', 'all'] as const).map(period =>
      <button key={period} type="button" aria-pressed={value === period} onClick={() => onChange(period)}
        className={'rounded-md px-2 py-2 text-sm font-semibold sm:px-3 ' +
          (value === period ? 'bg-panel shadow-sm' : 'text-ink-muted hover:bg-white/50')}>
        {period === 'all' ? 'Toàn bộ' : period + ' ngày'}
      </button>)}
  </div>;
}
