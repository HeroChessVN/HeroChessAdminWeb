import { formatNumber, formatPercent } from '../../lib/format';
import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { StatisticsCard } from './StatisticsUI';

import { buckets, dateLabel, TrendPlot, useTrendUnit, type HeroTrendDay, type MatchTrendDay } from './TrendPlot';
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
  const series = [
    { key: 'win', label: winLabel, color: '#97630b' },
    { key: showMatches ? 'matches' : 'pick', label: usageLabel, color: '#27688c' }
  ] as const;
  const { unit, hover, setHover, controls } = useTrendUnit(period);
  const points = buckets(rows, unit, range.from, range.to);
  const last = points.length - 1;
  const maxMatches = points.reduce((max, p) => Math.max(max, p.matches), 0);
  const countScale = Math.max(1, Math.ceil(maxMatches / 4)) * 4;
  const height = (p: typeof points[number], key: typeof series[number]['key']) =>
    key === 'matches' ? p.matches * 100 / countScale : p[key];
  const active = hover !== null && hover <= last ? hover : points.reduce((index, p, i) => p.lineups || p.matches ? i : index, -1);
  const current = points[active];
  return <StatisticsCard title={winLabel + ' và ' + usageLabel.toLowerCase() + ' theo thời gian'}
    description={showMatches ? 'Biểu đồ tính tất cả trận phù hợp với bộ lọc, kể cả các trang khác. Ngày tính theo giờ tạo trận tại Việt Nam.' :
      'Biểu đồ tính tất cả trận xếp hạng phù hợp với bộ lọc, kể cả các trang khác. Ngày tính theo giờ tạo trận tại Việt Nam.'}>
    {!current ? <p className="text-sm text-ink-muted">{showMatches ? 'Chưa có trận đấu khớp bộ lọc.' : 'Chưa có đội hình phù hợp để tính tỷ lệ.'}</p> : <>
      <p className="mb-3 text-sm text-ink-muted">Di chuột, chạm hoặc dùng phím mũi tên để xem từng mốc.{' '}
        {ranked ? 'Trục trái cho biết tỷ lệ thắng của bên đi trước. Chỉ tính trận giữa hai người xác định được bên đi trước và kết quả, kể cả trận hòa. Trục phải cho biết tổng số trận theo bộ lọc.' :
          showMatches ? 'Trục trái là tỷ lệ thắng, trục phải là số trận. Khi không có trận đã có kết quả, tỷ lệ thắng để trống.' :
          'Đường ngắt khi không đủ dữ liệu. ' + usageLabel + ' = ' + description.toLowerCase() + ' / tổng số đội hình khớp bộ lọc.'}</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          {series.map(s => <span key={s.key} className="inline-flex items-center gap-2" style={{ color: s.color }}>
            <span className="w-6 border-t-[3px]" style={{ borderStyle: s.key === 'win' ? 'solid' : 'dashed' }} />{s.label}
          </span>)}
        </div>
        {controls}
      </div>
      <figure className="mt-6" aria-label={'Biểu đồ đường ' + winLabel.toLowerCase() + ' và ' + usageLabel.toLowerCase()}>
        <TrendPlot points={points} unit={unit} active={active} setHover={setHover} countScale={showMatches ? countScale : undefined}
          series={series.map(s => ({ ...s, values: points.map(p => height(p, s.key)), dash: s.key === 'win' ? undefined : '6 4' }))}
          valueText={dateLabel(current.day) + ', ' + winLabel.toLowerCase() + ' ' + formatPercent(current.win) + ', ' + usageLabel.toLowerCase() + ' ' + (showMatches ? formatNumber(current.matches) : formatPercent(current.pick))} />
        <figcaption aria-live="polite" className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm tabular-nums">
          <strong>{dateLabel(current.day)}{current.until !== current.day && ' – ' + dateLabel(current.until)}</strong>
          {series.map(s => <span key={s.key} style={{ color: s.color }}>
            <strong>{s.label} {s.key === 'matches' ? formatNumber(current.matches) : formatPercent(current[s.key])}</strong>
            <span className="block text-xs text-ink-muted">{s.key === 'win'
              ? formatNumber(current.wins) + ' thắng / ' + formatNumber(current.decided) + (ranked ? ' trận đủ dữ liệu' : ' trận đã có kết quả')
              : s.key === 'matches' ? 'trận đã kết thúc' : formatNumber(current.picks) + (usage ? ' / ' : ' lượt chọn / ') + formatNumber(current.lineups) + ' đội hình'}</span>
          </span>)}
        </figcaption>
      </figure>
    </>}
  </StatisticsCard>;
}
