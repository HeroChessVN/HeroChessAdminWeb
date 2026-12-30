import { useSearchParams } from 'react-router-dom';
import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { formatNumber } from '../../lib/format';
import { matchLabel } from '../../lib/matchLabels';
import type { AdminBotAnalyticsDto } from '../../lib/types';
import { StatisticsCard } from './StatisticsUI';
import { buckets, TrendPlot, useTrendUnit } from './TrendPlot';

const levels = [
  { key: 'easy', color: 'var(--color-chart-3)' },
  { key: 'medium', color: 'var(--color-chart-1)' },
  { key: 'hard', color: 'var(--color-chart-2)' },
  { key: 'unknown', color: 'var(--color-chart-4)' }
];

export function BotDifficultyTrend({ rows, period, range }: {
  rows: AdminBotAnalyticsDto['difficultyTrend']; period: AnalyticsPeriod; range: { from?: string; to?: string };
}) {
  const { unit, controls } = useTrendUnit(period);
  const [params] = useSearchParams();
  if (!rows?.length) return <StatisticsCard title="Độ khó của máy">Chưa có trận đấu trong kỳ này.</StatisticsCard>;

  // Use the same calendar boundaries even when one difficulty appears later than the others.
  const from = range.from ?? rows[0]!.day;
  const to = range.to ?? rows[rows.length - 1]!.day;
  const series = levels.flatMap(level => {
    const days = rows.filter(r => r.difficulty === level.key).map(r => ({
      day: r.day, matches: r.matches, decided: r.matches, wins: r.playerWins
    }));
    if (!days.length) return [];
    const points = buckets(days, unit, from, to);
    const label = level.key === 'unknown' ? 'Chưa xác định' : matchLabel('difficulty', level.key);
    const q = new URLSearchParams(params);
    q.set('report', 'bot');
    q.set('difficulty', level.key);
    return [{ ...level, label, points, href: '?' + q }];
  });
  const total = rows.reduce((n, r) => n + r.matches, 0);
  const unknown = rows.filter(r => r.difficulty === 'unknown').reduce((n, r) => n + r.matches, 0);
  return <StatisticsCard title="So sánh theo thời gian"
    description="Tỷ lệ thắng của người chơi ở từng độ khó, tính cả trận hòa.">
    {unknown > 0 && <p className="mb-3 text-sm text-ink-muted">{formatNumber(unknown)} / {formatNumber(total)} trận chưa xác định độ khó. {series.length > 1 && 'Bấm “Chưa xác định” ở chú thích biểu đồ để ẩn hoặc hiện nhóm này.'}</p>}
    <TrendPlot key={unit} source="Độ khó" range={range} unit={unit} controls={controls}
      volume="Số trận đấu" wins="Tỷ lệ thắng của người chơi" lines={series} />
  </StatisticsCard>;
}
