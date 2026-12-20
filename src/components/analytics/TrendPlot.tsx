import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { formatNumber } from '../../lib/format';
import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';

export type HeroTrendDay = { day: string; lineups: number; picks: number; wins: number; decided: number };
export type MatchTrendDay = { day: string; matches: number; wins: number; decided: number };
type Unit = 'day' | 'week' | 'month';
const units = { day: 'Ngày', week: 'Tuần', month: 'Tháng' };
const dayMs = 86400000;
const asDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const vnDay = (iso: string) => asDay(Date.parse(iso) + 7 * 3600000);
export const dateLabel = (day: string) => day.split('-').reverse().join('/');
const percent = (n: number, total: number) => total > 0 ? n * 100 / total : null;

// Dates from the API are already calendar dates in Vietnam. Use UTC for date arithmetic only.
export function buckets(rows: (HeroTrendDay | MatchTrendDay)[], unit: Unit, from?: string, to?: string) {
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
    let wins = 0, decided = 0, picks = 0, lineups = 0, matches = 0;
    while (index < rows.length && rows[index]!.day <= until) {
      const row = rows[index++]!;
      wins += row.wins;
      decided += row.decided;
      if ('matches' in row) matches += row.matches;
      else {
        picks += row.picks;
        lineups += row.lineups;
      }
    }
    const day = asDay(cursor);
    result.push({ day, until, wins, decided, picks, lineups, matches,
      win: percent(wins, decided), pick: percent(picks, lineups) });
    cursor = next;
  }
  return result;
}

export function useTrendUnit(period: AnalyticsPeriod) {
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
  const controls = (
    <div className="inline-flex rounded-lg bg-surface-2 p-1" role="group" aria-label="Khoảng chia biểu đồ">
      {(Object.keys(units) as Unit[]).map(key => <button key={key} type="button" aria-pressed={unit === key}
        className="rounded-md px-3 py-1.5 text-sm font-semibold aria-pressed:bg-panel aria-pressed:text-gold-500 aria-pressed:shadow-sm"
        onClick={() => { setUnit(key); setHover(null); }}>{units[key]}</button>)}
    </div>
  );
  return { unit, hover, setHover, controls };
}

type Line = { key: string; color: string; values: (number | null)[]; dash?: string; radius?: number };

export function TrendPlot({ points, unit, active, setHover, series, countScale, matchScale, valueText, labelText }: {
  points: { day: string }[]; unit: Unit; active: number; setHover: (index: number) => void;
  series: Line[]; countScale?: number; matchScale?: number; valueText: string; labelText?: string;
}) {
  const last = points.length - 1;
  const x = (i: number) => last ? i * 100 / last : 50;
  const ticks = Array.from(new Set([0, Math.round(last / 3), Math.round(last * 2 / 3), last]));
  const label = (day: string) => unit === 'month' ? dateLabel(day).slice(3) : dateLabel(day).slice(0, 5);

  return (
    <div className={'relative ml-11 h-52 focus-within:outline-2 focus-within:outline-gold-500 text-xs tabular-nums text-ink-muted sm:h-60 ' + (countScale ? 'mr-12' : 'mr-4')}>
      {[0, 25, 50, 75, 100].map(tick => <div key={tick} className="absolute inset-x-0 border-t border-[#e4ded3]" style={{ bottom: tick + '%' }}>
        <span className="absolute right-full mr-2 -translate-y-1/2" style={{ color: countScale ? series[0]?.color : undefined }}>{matchScale ? formatNumber(tick * matchScale / 100) : tick + '%'}</span>
        {countScale && <span className="absolute left-full ml-2 -translate-y-1/2" style={{ color: series[1]?.color }}>
          {formatNumber(tick * countScale / 100)}
        </span>}
      </div>)}
      {ticks.map(i => <span key={i} className="absolute top-full mt-2 whitespace-nowrap"
        style={{ left: x(i) + '%', transform: 'translateX(-' + x(i) + '%)' }}>{label(points[i]!.day)}</span>)}
      <div aria-hidden className="absolute inset-y-0 border-l border-dotted border-[#867963]" style={{ left: x(active) + '%' }} />
      <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
        {series.map(s => {
          let connected = false;
          const path = points.map((_, i) => {
            const value = s.values[i];
            if (value == null) { connected = false; return ''; }
            const cmd = connected ? 'L' : 'M';
            connected = true;
            return cmd + x(i) + ' ' + (100 - value);
          }).join(' ');
          return <g key={s.key} stroke={s.color}>
            <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
              <path d={path} fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2.5" strokeLinejoin="round"
                strokeDasharray={s.dash} />
            </svg>
            {points.map((p, i) => {
              const value = s.values[i];
              if (value == null) return null;
              return <circle key={p.day} cx={x(i) + '%'} cy={(100 - value) + '%'} r={s.radius ?? (active === i ? 5 : last > 60 ? 1.7 : 3)}
                fill={s.radius ? 'none' : active === i ? s.color : 'white'} strokeWidth="1.8" />;
            })}
          </g>;
        })}
      </svg>
      <input type="range" min={0} max={last} value={active} aria-label={labelText ?? "Xem số liệu theo thời gian"}
        aria-valuetext={valueText}
        className="absolute inset-0 size-full cursor-crosshair opacity-0"
        onPointerMove={event => {
          const box = event.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(last, Math.round(last * (event.clientX - box.left) / box.width))));
        }}
        onChange={event => setHover(Number(event.target.value))} />
    </div>
  );
}
