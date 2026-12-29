import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { formatNumber as num, formatPercent as pct } from '../../lib/format';
import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { Segmented } from '../ui/Segmented';

import { minimumLinePoints, enoughData, sampleLabel, automaticChart, units, dateLabel, total, windowFor, type Bucket, type Unit } from '../../lib/trends';
export { buckets, type HeroTrendDay, type MatchTrendDay } from '../../lib/trends';

export function useTrendUnit(period: AnalyticsPeriod) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const value = params.get('trendUnit');
  const unit: Unit = value === 'day' || value === 'week' || value === 'month' ? value :
    period === 'all' ? 'month' : period === '7' ? 'day' : 'week';
  function setUnit(next: Unit) {
    const query = new URLSearchParams(params);
    query.set('trendUnit', next);
    setParams(query, { replace: true, state: location.state });
  }
  const controls = <Segmented label="Khoảng chia biểu đồ" value={unit} options={Object.entries(units) as [Unit, string][]} onChange={setUnit} />;
  return { unit, controls };
}

type Series = {
  key: string; label: string; color: string; points: Bucket[];
  href?: string; uid?: string;
};
type Props = {
  lines: Series[]; range: { from?: string; to?: string };
  pick?: string; volume?: string; wins?: string; results?: boolean;
  countOnly?: boolean; remove?: (key: string) => void; team?: boolean; source?: string; controls: React.ReactNode; unit: Unit;
};

const chartTypes = { auto: 'Tự động', bar: 'Cột', line: 'Đường' } as const;

const outcomes = [
  { key: 'wins', label: 'Thắng', color: 'var(--color-chart-3)' },
  { key: 'losses', label: 'Thua', color: 'var(--color-chart-loss)' },
  { key: 'draws', label: 'Hòa', color: 'var(--color-chart-draw)' }
] as const;

export function TrendPlot({ lines, range, pick, volume, wins = 'Tỷ lệ thắng', results, countOnly, remove, team, source, controls, unit }: Props) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, pin] = useState(false);
  const hidden = params.get('hiddenLines')?.split(',') ?? (lines.length > 1 ? ['unknown'] : []);
  function setQuery(key: string, value: string) {
    const q = new URLSearchParams(params);
    if (value) q.set(key, value);
    else q.delete(key);
    setParams(q, { replace: true, state: location.state });
  }
  function hide(keys: string[]) {
    const q = new URLSearchParams(params);
    q.set('hiddenLines', keys.join(','));
    setParams(q, { replace: true, state: location.state });
  }
  const metrics = { win: countOnly ? undefined : wins, pick, volume, results: results ? 'Thắng, thua, hòa' : undefined };
  const requested = params.get('metric');
  const metric = countOnly ? 'volume' : requested === 'pick' && pick || requested === 'volume' && volume || requested === 'results' && results ? requested : 'win';
  const count = metric === 'volume' || metric === 'results';
  const points = lines[0]?.points ?? [];
  const visible = lines.filter(s => !hidden.includes(s.key));
  const shown = visible.length ? visible : lines;
  if (!points.length) return <p className="py-4 text-sm text-ink-muted">Chưa có dữ liệu phù hợp với bộ lọc.</p>;
  const series = metric === 'results' ? outcomes.map(o => ({ ...o, href: lines[0]?.href,
    values: points.map(p => p.decided ? o.key === 'losses' ? p.decided - p.wins - p.draws : p[o.key] : null) }))
    : shown.map(s => ({ ...s, values: s.points.map(p => metric === 'volume'
      ? pick && source ? (p.lineups ? p.picks : null) : p.matches || null : metric === 'pick' ? p.pick : p.win) }));
  const selected = params.get('chartType');
  const mode = selected === 'bar' || selected === 'line' ? selected : 'auto';
  const chart = mode === 'auto' ? automaticChart(series) : mode;
  const interval = units[unit].toLowerCase();
  const bars = chart === 'bar';
  const isolated = !bars && series.some(({ values }) => values.some((v, i) =>
    v !== null && values[i - 1] == null && values[i + 1] == null));
  const maximum = series.reduce((m, s) => s.values.reduce<number>((n, v) => Math.max(n, v ?? 0), m), 0);
  const scale = count ? Math.max(4, Math.ceil(maximum / 4) * 4) : maximum <= 10 ? 20 : maximum <= 40 ? 50 : 100;
  const last = points.length - 1;
  const x = (i: number) => (i + .5) * 100 / points.length;
  const ticks = [...new Set([0, Math.round(last / 3), Math.round(last * 2 / 3), last])];
  const active = hover !== null && hover <= last ? hover : null;
  const current = active === null ? undefined : points[active];
  const date = current ? dateLabel(current.day) + (current.until === current.day ? '' : ' – ' + dateLabel(current.until)) : '';
  const hasData = series.some(s => s.values.some(v => v !== null));
  const close = () => { pin(false); setHover(null); };
  function history(href: string, point?: Bucket) {
    const q = new URLSearchParams(href.slice(1));
    q.delete('matchPage');
    q.delete('hiddenLines');
    if (q.has('hero') && source && metric === 'win') q.set('excludeMirrors', 'true');
    q.delete('match');
    if (point) {
      const { from, to } = windowFor(point.day, point.until, range);
      q.set('since', from);
      q.set('until', to);
    }
    const to = '?' + q;
    return { to, state: { previousHistory: { name: source ?? 'lịch sử trận đấu', steps: 1, visit: to } } };
  }
  const details = series.map((s, i) => {
    const p = active === null ? undefined : shown[i]?.points[active];
    const v = active === null ? null : s.values[active];
    const note = !p || count || v == null ? '' : metric === 'win'
      ? num(p.wins) + ' thắng / ' + num(p.decided) + (team ? ' đội hình' : ' trận') + ' · ' + sampleLabel(p.decided)
      : num(p.picks) + ' / ' + num(p.lineups) + ' đội hình';
    return { ...s, available: v != null, label: !source && metric !== 'results' ? metrics[metric] : s.label, value: v == null ? 'Không có dữ liệu' : count ? num(v) : pct(v), note };
  });
  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {countOnly ? <strong>{volume}</strong> : <Segmented label="Chỉ số biểu đồ" value={metric}
        options={Object.entries(metrics).flatMap(([key, label]) => label ? [[key, label] as const] : [])}
        onChange={key => { setQuery('metric', key); close(); }} />}
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto" aria-label="Kiểu biểu đồ" value={mode}
          title={`Tự động dùng đường khi có số liệu từ ${minimumLinePoints} ${interval} liên tiếp, ngược lại dùng cột.`}
          onChange={e => { setQuery('chartType', e.target.value === 'auto' ? '' : e.target.value); close(); }}>
          {Object.entries(chartTypes).map(([key, label]) => <option key={key} value={key}>{key === 'auto' ? label : 'Biểu đồ ' + label.toLowerCase()}</option>)}
        </select>
        {controls}
      </div>
    </div>
    {source && <div role="group" aria-label="Hiện trên biểu đồ" className="flex flex-wrap items-center gap-1.5">{lines.map(line => {
      const on = shown.includes(line);
      return <button type="button" key={line.key} aria-pressed={on} disabled={on && shown.length === 1}
        onClick={() => { hide(on ? [...hidden, line.key] : hidden.filter(k => k !== line.key)); close(); }}
        className="flex items-center gap-2 rounded-md border border-border px-2 py-0.5 text-body-regular text-text-primary hover:bg-surface-2 aria-[pressed=false]:line-through aria-[pressed=false]:opacity-50"><span className="size-2.5 rounded-full" style={{ background: line.color }} aria-hidden />{line.label}{line.uid && lines.some(l => l !== line && l.label === line.label) && ' · ' + line.uid}</button>;
    })}</div>}
    {metric === 'results' && <div className="flex flex-wrap gap-4 text-sm font-bold">{outcomes.map(o =>
      <span key={o.key} style={{ color: o.color }}>■ {o.label}</span>)}</div>}
    {!hasData ? <p className="rounded-lg bg-surface-2 p-4 text-sm">Chưa có dữ liệu để tính {metrics[metric]?.toLowerCase()} trong kỳ này.</p> :
    <figure className="relative pb-8 pt-2 text-xs text-ink-muted" aria-label={'Biểu đồ ' + chartTypes[chart].toLowerCase() + ' · ' + metrics[metric]}
      onMouseLeave={() => { if (!pinned) setHover(null); }} onKeyDown={e => { if (e.key === 'Escape') close(); }}>
      <div className="relative ml-12 mr-2 h-48 tabular-nums focus-within:outline-2 focus-within:outline-gold-500 sm:h-60">
        {[0, 1, 2, 3, 4].map(i => <div key={i} className="absolute inset-x-0 border-t border-border/60" style={{ bottom: i * 25 + '%' }}>
          <span className="absolute right-full mr-2 -translate-y-1/2">{num(scale * i / 4)}{!count && '%'}</span>
        </div>)}
        {ticks.map(i => <span key={i} className="absolute top-full mt-2 whitespace-nowrap"
          style={{ left: x(i) + '%', transform: 'translateX(-' + x(i) + '%)' }}>
          {unit === 'month' ? dateLabel(points[i]!.day).slice(3) : dateLabel(points[i]!.day).slice(0, 5)}</span>)}
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
          {series.map((s, j) => {
            const width = 75 / points.length / series.length;
            const path = bars ? '' : s.values.map((v, i) => v == null ? '' :
              (s.values[i - 1] == null ? 'M' : 'L') + x(i) + ' ' + (100 - v * 100 / scale)).join(' ');
            return <g key={s.key} fill={s.color}>
              {!bars && <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
                <path d={path} fill="none" vectorEffect="non-scaling-stroke" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" />
              </svg>}
              {s.values.map((v, i) => {
                if (v == null) return null;
                const h = v * 100 / scale;
                if (bars) {
                  const center = x(i) + (j + .5 - series.length / 2) * width;
                  return <rect key={i} x={center + '%'} y={h ? (100 - h) + '%' : 'calc(100% - 3px)'} height={h ? h + '%' : 3}
                    style={{ width: 'min(36px, ' + width * .86 + '%)', transformBox: 'fill-box', transform: 'translateX(-50%)' }} rx="2" />;
                }
                const single = s.values[i - 1] == null && s.values[i + 1] == null;
                return active === i || single ? <circle key={i} cx={x(i) + '%'} cy={(100 - h) + '%'} r={active === i ? 4 : 3} stroke="var(--color-panel)" /> : null;
              })}
            </g>;
          })}
        </svg>
        {active !== null && <div className="absolute inset-y-0 border-l border-dashed border-ink-muted" style={{ left: x(active) + '%' }} />}
        <input type="range" min={0} max={last} value={active ?? last} aria-label={'Xem ' + metrics[metric]?.toLowerCase()}
          aria-valuetext={current ? [date, ...details.map(s => s.label + ' ' + s.value + ' ' + s.note)].join(', ') : undefined}
          className="absolute inset-0 size-full cursor-crosshair opacity-0"
          onFocus={() => setHover(i => i ?? last)} onBlur={() => { if (!pinned) setHover(null); }}
          onPointerMove={e => {
            if (pinned || e.pointerType !== 'mouse') return;
            const r = e.currentTarget.getBoundingClientRect();
            setHover(Math.min(last, Math.max(0, Math.floor(points.length * (e.clientX - r.left) / r.width))));
          }}
          onClick={e => {
            const r = e.currentTarget.getBoundingClientRect();
            if (e.detail) setHover(Math.max(0, Math.min(last, Math.floor(points.length * (e.clientX - r.left) / r.width))));
            pin(true);
          }}
          onKeyDown={e => { if (e.key === 'Enter') pin(true); }}
          onChange={e => setHover(Number(e.target.value))} />
      </div>
      {current && <div className={'absolute top-0 z-10 max-h-60 w-72 max-w-full overflow-auto rounded-card border border-border bg-panel p-3 text-ink shadow-lg ' +
        (x(active!) > 50 ? 'left-0 ' : 'right-0 ') + (pinned ? '' : 'pointer-events-none')}>
        <div className="flex justify-between font-bold">{date}{pinned && <button type="button" onClick={close}>Đóng</button>}</div>
        {details.map(s => <div key={s.key} className="mt-2">
          <div className="flex justify-between gap-3 font-bold" style={{ color: s.color }}>
            {pinned && source && s.href && s.available ? <Link className="underline" {...history(s.href, current)}>{s.label} →</Link> : s.label}
            <span>{s.value}</span>
          </div>{s.note}
        </div>)}
        {pinned && !source && <Link className="mt-2 block font-semibold text-gold-500 underline" {...history('?' + params, current)}>Xem trận trong khoảng này →</Link>}
      </div>}
    </figure>}
    <p className="text-xs text-ink-muted">Chọn một mốc trên biểu đồ để xem trận đấu.{isolated && ' Chấm riêng lẻ là mốc không có dữ liệu liền kề.'}</p>
    {source && <div className="table-scroll max-h-72"><table className="data-table text-sm tabular-nums">
      <thead><tr><th>{source}</th><th>Thắng / {team ? 'Số đội hình' : 'Số trận tính tỷ lệ'}</th><th>{wins}</th>{pick && <th>{pick}</th>}<th>{volume}</th></tr></thead>
      <tbody>{lines.map(line => {
        const t = total(line.points);
        return <tr key={line.key}>
          <td className="whitespace-nowrap">{remove && <button type="button" aria-label={'Bỏ chọn ' + line.label} onClick={() => remove(line.key)} className="mr-2 px-1 text-base text-ink-muted hover:text-ink">×</button>}<Link {...history(line.href!)} className="font-bold hover:underline" style={{ color: line.color }}>{line.label} →</Link>
            {line.uid && <small className="block text-ink-muted">{line.uid}</small>}</td>
          <td>{num(t.wins)} / {num(t.decided)}</td>
          <td><b>{pct(t.win)}</b>{!enoughData(t.decided) && <small className="block text-ink-muted">{sampleLabel(t.decided)}</small>}</td>
          {pick && <td>{pct(t.pick)}</td>}<td>{num(pick ? t.picks : t.matches)}</td>
        </tr>;
      })}</tbody>
    </table></div>}
  </div>;
}
