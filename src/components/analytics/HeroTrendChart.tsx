import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { StatisticsCard } from './StatisticsUI';

import { buckets, TrendPlot, useTrendUnit, type HeroTrendDay, type MatchTrendDay } from './TrendPlot';
export type { HeroTrendDay, MatchTrendDay } from './TrendPlot';

export function HeroTrendChart({ rows, period, range, usage }: {
  period: AnalyticsPeriod; range: { from?: string; to?: string };
} & ({ usage: 'player' | 'ranked' | 'bot'; rows: MatchTrendDay[] } | { usage?: 'faction' | 'equipped' | 'activated'; rows: HeroTrendDay[] })) {
  const ranked = usage === 'ranked';
  const bot = usage === 'bot';
  const showMatches = bot || ranked || usage === 'player';
  const winLabel = bot ? 'Tỷ lệ thắng của người chơi' : ranked ? 'Tỷ lệ thắng của bên đi trước' : 'Tỷ lệ thắng';
  const usageLabel = ranked || bot ? 'Số trận đấu' : showMatches ? 'Số trận chơi' : usage ? 'Tỷ lệ sử dụng' : 'Tỷ lệ chọn';
  const description = usage === 'faction' ? 'Đội hình có ít nhất một tướng thuộc phe' :
    usage === 'activated' ? 'Đội hình đã kích hoạt kỹ năng ít nhất một lần' :
    usage === 'equipped' ? 'Đội hình đã trang bị kỹ năng, kể cả khi chưa kích hoạt' : 'Đội hình có chọn tướng';
  const { unit, controls } = useTrendUnit(period);
  const points = buckets(rows, unit, range.from, range.to);
  const hasTotals = rows.some(row => row.matches != null);
  return <StatisticsCard title="Diễn biến theo thời gian"
    description={'Tính tất cả trận khớp bộ lọc theo ngày kết thúc (giờ Việt Nam). ' +
      (ranked ? 'Thắng, thua và hòa tính theo bên đi trước. Số trận đấu gồm cả trận chưa xác định bên đi trước.' :
        showMatches ? 'Tỷ lệ thắng tính cả trận hòa.' : usageLabel + ' = ' + description.toLowerCase() + ' / tổng số đội hình phù hợp.')}>
    <TrendPlot key={unit} range={range} unit={unit} controls={controls} wins={winLabel}
      volume={hasTotals ? 'Số trận đấu' : undefined} results={rows.some(row => row.draws != null)}
      pick={showMatches ? undefined : usageLabel}
      lines={[{ key: 'history', label: 'Kết quả', color: 'var(--color-gold-500)', points }]} />
  </StatisticsCard>;
}
