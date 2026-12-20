import { useState } from 'react';
import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { formatNumber, formatPercent } from '../../lib/format';
import { matchLabel } from '../../lib/matchLabels';
import type { AdminBotAnalyticsDto } from '../../lib/types';
import { StatisticsCard } from './StatisticsUI';
import { buckets, dateLabel, TrendPlot, useTrendUnit } from './TrendPlot';

const levels = [
  { key: 'easy', color: '#10715c', dash: undefined, radius: 7 },
  { key: 'medium', color: '#27688c', dash: '8 4', radius: 5 },
  { key: 'hard', color: '#b23e30', dash: '3 3', radius: 3 },
  { key: 'unknown', color: '#67557e', dash: '9 3 2 3', radius: 1 }
];

export function BotDifficultyTrend({ rows, period, range }: {
  rows: AdminBotAnalyticsDto['difficultyTrend']; period: AnalyticsPeriod; range: { from?: string; to?: string };
}) {
  const { unit, hover, setHover, controls } = useTrendUnit(period);
  const [hidden, setHidden] = useState<string[]>([]);
  if (!rows?.length) return null;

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
    return [{ ...level, label, points, values: points.map(p => p.win) }];
  });
  const visible = series.filter(line => !hidden.includes(line.key));
  const points = visible[0]?.points;
  if (!points?.length) return null;
  const active = hover ?? points.reduce((last, _, i) => visible.some(s => s.points[i]?.matches) ? i : last, 0);
  const current = points[active]!;
  const date = dateLabel(current.day) + (current.until !== current.day ? ' – ' + dateLabel(current.until) : '');
  const valueText = [date, ...visible.map(s => s.label + ' ' + formatPercent(s.values[active]))].join(', ');

  return <StatisticsCard title="Tỷ lệ thắng của người chơi theo độ khó"
    description="Tính theo ngày tạo trận, giờ Việt Nam. Tỷ lệ thắng tính trên tất cả trận đã kết thúc ở từng độ khó, kể cả trận hòa.">
    <p className="mb-3 text-sm text-ink-muted">Bấm vào tên độ khó để ẩn hoặc hiện từng đường. Di chuột, chạm hoặc dùng phím mũi tên để xem từng mốc. Đường ngắt khi không có trận.</p>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Độ khó hiển thị">
        {series.map(s => {
          const shown = !hidden.includes(s.key);
          return <button key={s.key} type="button" aria-pressed={shown} disabled={shown && visible.length === 1}
            style={{ color: shown ? s.color : undefined }}
            className="inline-flex items-center gap-2 rounded-lg border border-current px-3 py-2 text-sm font-semibold text-ink-muted aria-pressed:bg-surface-2 aria-[pressed=false]:line-through"
            onClick={() => {
              setHidden(shown ? [...hidden, s.key] : hidden.filter(k => k !== s.key));
              setHover(null);
            }}>
            <svg aria-hidden width="24" height="6"><path d="M0 3H24" stroke="currentColor" strokeWidth="3" strokeDasharray={s.dash} /></svg>
            {s.label}
          </button>;
        })}
      </div>
      {controls}
    </div>
    <figure className="mt-6" aria-label="Biểu đồ đường so sánh tỷ lệ thắng của người chơi theo độ khó">
      <TrendPlot points={points} unit={unit} active={active} setHover={setHover} series={visible} valueText={valueText} />
      <figcaption aria-live="polite" className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm tabular-nums">
        <strong>{date}</strong>
        {visible.map(s => {
          const point = s.points[active]!;
          return <span key={s.key} style={{ color: s.color }}>
            <strong>{s.label} {formatPercent(point.win)}</strong>
            <span className="block text-xs text-ink-muted">{point.matches
              ? formatNumber(point.wins) + ' thắng / ' + formatNumber(point.matches) + ' trận' : 'Không có trận'}</span>
          </span>;
        })}
      </figcaption>
    </figure>
  </StatisticsCard>;
}
