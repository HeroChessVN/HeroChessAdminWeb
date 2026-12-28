import type { AnalyticsPeriod } from '../lib/analyticsPeriod';
import { Segmented } from './ui/Segmented';

const periods = [['7', '7 ngày'], ['30', '30 ngày'], ['90', '90 ngày'], ['all', 'Toàn bộ']] as const;

export function AnalyticsPeriodSelect({ value, onChange }: { value: AnalyticsPeriod; onChange: (value: AnalyticsPeriod) => void }) {
  return <Segmented label="Khoảng thời gian thống kê" value={value} options={periods} onChange={onChange} />;
}
