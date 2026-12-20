import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { formatNumber, formatPercent } from '../../lib/format';
import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { StatisticsCard } from './StatisticsUI';

export type HeroTrendDay = { day: string; lineups: number; picks: number; wins: number; decided: number };
type Unit = 'day' | 'week' | 'month';
const units = { day: 'Ngày', week: 'Tuần', month: 'Tháng' };
const dayMs = 86400000;
const asDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const vnDay = (iso: string) => asDay(Date.parse(iso) + 7 * 3600000);
const dateLabel = (day: string) => day.split('-').reverse().join('/');
const percent = (n: number, total: number) => total > 0 ? n * 100 / total : null;

// Dates from the API are already calendar dates in Vietnam. Use UTC for date arithmetic only.
function buckets(rows: HeroTrendDay[], unit: Unit, from?: string, to?: string) {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last) return [];
  const start = from ? vnDay(from) : first.day;
  const end = to ? vnDay(to) : last.day;
  const result = [];
  let index = 0;
  for (let cursor = Date.parse(start); cursor <= Date.parse(end);) {
    const d = new Date(cursor);
    const next = unit === 'month' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
      : cursor + dayMs * (unit === 'week' ? 7 - (d.getUTCDay() + 6) % 7 : 1);
    const until = asDay(Math.min(next - dayMs, Date.parse(end)));
    let wins = 0, decided = 0, picks = 0, lineups = 0;
    while (index < rows.length && rows[index]!.day <= until) {
      const row = rows[index++]!;
      wins += row.wins;
      decided += row.decided;
      picks += row.picks;
      lineups += row.lineups;
    }
    const day = asDay(cursor);
    result.push({ day, until, wins, decided, picks, lineups,
      win: percent(wins, decided), pick: percent(picks, lineups) });
    cursor = next;
  }
  return result;
}

export function HeroTrendChart({ rows, period, range, usage }: {
  usage?: 'faction' | 'equipped' | 'activated';
  rows: HeroTrendDay[]; period: AnalyticsPeriod; range: { from?: string; to?: string };
}) {
  const usageLabel = usage ? 'Tỷ lệ sử dụng' : 'Tỷ lệ chọn';
  const description = usage === 'faction' ? 'Đội hình có ít nhất một tướng thuộc phe' :
    usage === 'activated' ? 'Đội hình đã kích hoạt kỹ năng ít nhất một lần' :
    usage === 'equipped' ? 'Đội hình đã trang bị kỹ năng, kể cả khi chưa kích hoạt' : 'Đội hình có chọn tướng';
  const series = [
    { key: 'win', label: 'Tỷ lệ thắng', color: '#97630b' },
    { key: 'pick', label: usageLabel, color: '#27688c' }
  ] as const;
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const value = params.get('trendUnit');
  const unit: Unit = value === 'day' || value === 'week' || value === 'month' ? value :
    period === 'all' ? 'month' : period === '90' ? 'week' : 'day';
  function setUnit(next: Unit) {
    const query = new URLSearchParams(params);
    query.set('trendUnit', next);
    setParams(query, { replace: true, state: location.state });
  }
  const [hover, setHover] = useState<number | null>(null);
  const points = buckets(rows, unit, range.from, range.to);
  const last = points.length - 1;
  const active = hover ?? points.reduce((index, p, i) => p.lineups ? i : index, -1);
  const current = points[active];
  const x = (i: number) => last ? i * 100 / last : 50;
  const ticks = Array.from(new Set([0, Math.round(last / 3), Math.round(last * 2 / 3), last]));
  const label = (day: string) => unit === 'month' ? dateLabel(day).slice(3) : dateLabel(day).slice(0, 5);

  return <StatisticsCard title={'Tỷ lệ thắng và ' + usageLabel.toLowerCase() + ' theo thời gian'}
    description="Trận xếp hạng theo ngày tạo trận, giờ Việt Nam. Số liệu tính trên tất cả các trang khớp bộ lọc.">
    {!current ? <p className="text-sm text-ink-muted">Chưa có đội hình phù hợp để tính tỷ lệ.</p> : <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          {series.map(s => <span key={s.key} className="inline-flex items-center gap-2" style={{ color: s.color }}>
            <span className="w-6 border-t-[3px]" style={{ borderStyle: s.key === 'win' ? 'solid' : 'dashed' }} />{s.label}
          </span>)}
        </div>
        <div className="inline-flex rounded-lg bg-surface-2 p-1" role="group" aria-label="Khoảng chia biểu đồ">
          {(Object.keys(units) as Unit[]).map(key => <button key={key} type="button" aria-pressed={unit === key}
            className="rounded-md px-3 py-1.5 text-sm font-semibold aria-pressed:bg-panel aria-pressed:text-gold-500 aria-pressed:shadow-sm"
            onClick={() => { setUnit(key); setHover(null); }}>{units[key]}</button>)}
        </div>
      </div>
      <figure className="mt-6" aria-label={'Biểu đồ đường tỷ lệ thắng và ' + usageLabel.toLowerCase()}>
        <div className="relative ml-11 mr-4 h-52 focus-within:outline-2 focus-within:outline-gold-500 text-xs tabular-nums text-ink-muted sm:h-60">
          {[0, 25, 50, 75, 100].map(tick => <div key={tick} className="absolute inset-x-0 border-t border-[#e4ded3]" style={{ bottom: tick + '%' }}>
            <span className="absolute right-full mr-2 -translate-y-1/2">{tick}%</span>
          </div>)}
          {ticks.map(i => <span key={i} className="absolute top-full mt-2 whitespace-nowrap"
            style={{ left: x(i) + '%', transform: 'translateX(-' + x(i) + '%)' }}>{label(points[i]!.day)}</span>)}
          <div aria-hidden className="absolute inset-y-0 border-l border-dotted border-[#867963]" style={{ left: x(active) + '%' }} />
          <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
            {series.map(s => {
              let connected = false;
              const path = points.map((p, i) => {
                const value = p[s.key];
                if (value === null) { connected = false; return ''; }
                const cmd = connected ? 'L' : 'M';
                connected = true;
                return cmd + x(i) + ' ' + (100 - value);
              }).join(' ');
              return <g key={s.key} stroke={s.color}>
                <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
                  <path d={path} fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2.5" strokeLinejoin="round"
                    strokeDasharray={s.key === 'pick' ? '6 4' : undefined} />
                </svg>
                {points.map((p, i) => {
                  const value = p[s.key];
                  if (value === null) return null;
                  return <circle key={p.day} cx={x(i) + '%'} cy={(100 - value) + '%'} r={active === i ? 5 : last > 60 ? 1.7 : 3}
                    fill={active === i ? s.color : 'white'} strokeWidth="1.8" />;
                })}
              </g>;
            })}
          </svg>
          <input type="range" min={0} max={last} value={active} aria-label="Xem số liệu theo thời gian"
            aria-valuetext={dateLabel(current.day) + ', thắng ' + formatPercent(current.win) + ', ' + usageLabel.toLowerCase() + ' ' + formatPercent(current.pick)}
            className="absolute inset-0 size-full cursor-crosshair opacity-0"
            onPointerMove={event => {
              const box = event.currentTarget.getBoundingClientRect();
              setHover(Math.max(0, Math.min(last, Math.round(last * (event.clientX - box.left) / box.width))));
            }}
            onChange={event => setHover(Number(event.target.value))} />
        </div>
        <figcaption aria-live="polite" className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm tabular-nums">
          <strong>{dateLabel(current.day)}{current.until !== current.day && ' – ' + dateLabel(current.until)}</strong>
          {series.map(s => <span key={s.key} style={{ color: s.color }}>
            <strong>{s.label} {formatPercent(current[s.key])}</strong>
            <span className="block text-xs text-ink-muted">{s.key === 'win'
              ? formatNumber(current.wins) + ' thắng / ' + formatNumber(current.decided) + ' trận xác định kết quả'
              : formatNumber(current.picks) + (usage ? ' / ' : ' lượt chọn / ') + formatNumber(current.lineups) + ' đội hình'}</span>
          </span>)}
        </figcaption>
      </figure>
      <p className="mt-3 text-xs text-ink-muted">Di chuột, chạm hoặc dùng phím mũi tên để xem từng mốc. Đường ngắt khi không đủ dữ liệu. {usageLabel} = {description.toLowerCase()} / tổng số đội hình khớp bộ lọc.</p>
    </>}
  </StatisticsCard>;
}
