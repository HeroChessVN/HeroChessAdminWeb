import { useState } from 'react';
import { RefreshCw, Users } from 'lucide-react';
import { api, buildQuery } from '../../lib/api';
import { classLabel } from '../../lib/classLabel';
import { formatCoin, formatNumber } from '../../lib/format';
import { useResource } from '../../lib/useResource';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';

type Period = 'day' | 'month' | 'year';
type Metric = 'logins' | 'newPlayers' | 'matches' | 'coinSpent';
interface Point {
  date: string;
  logins: number | null;
  newPlayers: number;
  matches: number;
  coinSpent: string;
}
export interface Activity {
  timeZone: string;
  period: Period;
  from: string;
  to: string;
  loginTrackedFrom: string;
  points: Point[];
  favoriteHeroes: { heroId: string; heroName: string; classCode: string; picks: number }[];
}

const metricLabels: Record<Metric, string> = {
  logins: 'Lượt đăng nhập',
  newPlayers: 'Đăng ký mới',
  matches: 'Trận hoàn tất',
  coinSpent: 'Coin đã tiêu'
};
const metrics = Object.keys(metricLabels) as Metric[];
const vietnamDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });
const vietnamDateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
const dayLabel = (value: string) => value.slice(0, 10).split('-').reverse().join('/');
const bucketLabel = (point: Point, period: Period) => period === 'day' ? point.date.slice(11, 16)
  : period === 'year' ? `Tháng ${Number(point.date.slice(5, 7))}` : dayLabel(point.date).slice(0, 5);

function displayValue(value: Point[Metric], metric: Metric) {
  return metric === 'coinSpent' ? formatCoin(value) : formatNumber(value as number | null);
}

function ActivityChart({ points, period, metric }: { points: Point[]; period: Period; metric: Metric }) {
  const values = points.map(point => point[metric] === null ? null : BigInt(point[metric]!));
  const maximum = values.reduce<bigint>((max, value) => value !== null && value > max ? value : max, 0n);
  if (values.every(value => value === null)) return <EmptyState title="Chưa ghi nhận lượt đăng nhập trong kỳ này" />;
  const interval = Math.ceil(points.length / 8);
  return (
    <div className="space-y-3">
      <div className="flex h-40 items-end gap-1 rounded-lg border border-border bg-surface-2 px-3 pt-4" role="img" aria-label={metricLabels[metric]}>
        {points.map((point, index) => {
          const value = values[index];
          const height = maximum > 0n && value ? Number(value * 10000n / maximum) / 100 : 0;
          return <div key={point.date} className="flex h-full min-w-0 flex-1 items-end"
            title={`${bucketLabel(point, period)} · ${value === null ? 'Chưa có dữ liệu' : displayValue(point[metric], metric)}`}>
            <div className={value === null ? 'h-px w-full bg-border' : 'w-full rounded-t-sm bg-gold-500/80'}
              style={value === null ? undefined : { height: height ? `max(2px, ${height}%)` : '1px' }} />
          </div>;
        })}
      </div>
      <div className="flex justify-between gap-2 text-xs tabular-nums text-ink-muted" aria-hidden>
        {points.filter((_, index) => index % interval === 0 || index === points.length - 1)
          .map(point => <span key={point.date}>{bucketLabel(point, period)}</span>)}
      </div>
      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer font-medium">Xem bảng số liệu</summary>
        <div className="table-scroll mt-3">
          <table className="data-table">
            <thead><tr><th>{period === 'day' ? 'Giờ' : period === 'year' ? 'Tháng' : 'Ngày'}</th>
              {metrics.map(key => <th key={key} className="text-right">{metricLabels[key]}</th>)}</tr></thead>
            <tbody>{points.map(point => <tr key={point.date}>
              <th scope="row">{bucketLabel(point, period)}</th>
              {metrics.map(key => <td key={key} className="text-right tabular-nums">{displayValue(point[key], key)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export function PlayerActivity() {
  const today = vietnamDate.format(new Date());
  const [selection, setSelection] = useState<{ period: Period; date: string }>(() => ({ period: 'month', date: today }));
  const [yearInput, setYearInput] = useState(today.slice(0, 4));
  const [metric, setMetric] = useState<Metric>('newPlayers');
  const { period, date } = selection;
  const dateValue = period === 'day' ? date : period === 'month' ? date.slice(0, 7) : date.slice(0, 4);
  const resource = useResource<Activity>(signal => api.get(`/admin/analytics/players/activity${buildQuery({ period, date })}`, signal), [period, date]);
  const data = resource.data;
  const totals = data?.points.reduce((sum, point) => ({
    logins: point.logins === null ? sum.logins : (sum.logins ?? 0) + point.logins,
    newPlayers: sum.newPlayers + point.newPlayers,
    matches: sum.matches + point.matches,
    coinSpent: sum.coinSpent + BigInt(point.coinSpent)
  }), { logins: null as number | null, newPlayers: 0, matches: 0, coinSpent: 0n });

  return <Card title={<span className="flex items-center gap-2"><Users size={18} className="text-gold-500" /> Hoạt động người chơi</span>}
    actions={<Button variant="secondary" icon={<RefreshCw size={15} />} onClick={resource.reload}>Làm mới</Button>}>
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <label><span className="field-label">Xem theo</span>
        <select className="input" value={period} onChange={event => setSelection(current => ({ ...current, period: event.target.value as Period }))}>
          <option value="day">Ngày</option><option value="month">Tháng</option><option value="year">Năm</option>
        </select>
      </label>
      {period === 'year' ? <label><span className="field-label">Năm thống kê</span>
        <input className="input" type="number" step={1} min={1} max={Number(today.slice(0, 4))} value={yearInput}
          onBlur={() => setYearInput(dateValue)}
          onChange={event => {
            const year = event.currentTarget.value;
            setYearInput(year);
            if (event.currentTarget.validity.valid && /^\d{4}$/.test(year)) setSelection({ period, date: year + '-01-01' });
          }} />
      </label> : <label><span className="field-label">{period === 'day' ? 'Ngày thống kê' : 'Tháng thống kê'}</span>
        <input className="input" type={period === 'day' ? 'date' : 'month'} value={dateValue}
          max={period === 'day' ? today : today.slice(0, 7)}
          onChange={event => {
            if (!event.currentTarget.validity.valid || !event.target.value) return;
            setYearInput(event.target.value.slice(0, 4));
            setSelection({ period, date: period === 'day' ? event.target.value : event.target.value + '-01' });
          }} />
      </label>}
    </div>

    {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} />
      : resource.loading ? <Skeleton className="h-56 w-full" />
        : data && totals ? <div className="space-y-5">
          <p className="text-xs text-ink-muted">{dayLabel(data.from)} – {dayLabel(data.to)} · Giờ Việt Nam</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Chỉ số hiển thị trên biểu đồ">
            {metrics.map(key => <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}
              className={`rounded-lg border p-3 text-left ${metric === key ? 'border-gold-500 bg-gold-500/10' : 'border-border bg-surface-2 hover:border-border-strong'}`}>
              <span className="block text-xs font-semibold text-ink-muted">{metricLabels[key]}</span>
              <span className="mt-1 block break-all text-lg font-semibold tabular-nums">
                {displayValue(key === 'coinSpent' ? totals.coinSpent.toString() : totals[key], key)}
              </span>
            </button>)}
          </div>
          <ActivityChart points={data.points} period={data.period} metric={metric} />
          <p className="text-xs text-ink-muted">
            Đăng nhập được ghi nhận từ {vietnamDateTime.format(new Date(data.loginTrackedFrom))}. Coin đã tiêu gồm các giao dịch mua trong cửa hàng.
          </p>
          <section aria-labelledby="player-favorite-title" className="space-y-2">
            <h3 id="player-favorite-title" className="font-semibold">Quân được chọn nhiều nhất</h3>
            <p className="text-xs text-ink-muted">Theo lượt xuất hiện trong đội hình của người chơi, tính trên trận đã hoàn tất và loại trừ quân Tốt.</p>
            {data.favoriteHeroes.length === 0 ? <EmptyState title="Chưa ghi nhận lượt chọn quân trong kỳ này" />
              : <div className="table-scroll"><table className="data-table">
                <thead><tr><th>Hero</th><th>Loại quân</th><th className="text-right">Lượt chọn</th></tr></thead>
                <tbody>{data.favoriteHeroes.map(hero => <tr key={hero.heroId}>
                  <th scope="row">{hero.heroName}</th><td>{classLabel(hero.classCode)}</td>
                  <td className="text-right tabular-nums">{formatNumber(hero.picks)}</td>
                </tr>)}</tbody>
              </table></div>}
          </section>
        </div> : null}
  </Card>;
}
