import { DailyBreakdown } from './ActivePlayers';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import { api } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';
import { StatisticsCard, StatisticsHeading, Pager } from './StatisticsUI';
import { BadgeCheck, Clock, Gamepad2, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { formatDecimal, formatNumber, formatPercent } from '../../lib/format';

export type Day = {
  day: string; active: number; matches: number; sessions: number;
  seconds: number; eligible: number; returned: number;
};

export function changeLabel(value: number) {
  if (!value) return 'Không đổi';
  if (Math.abs(value) < 0.0005) return value > 0 ? 'Tăng < 0,1%' : 'Giảm < 0,1%';
  return (value > 0 ? '+' : '') + formatPercent(value * 100);
}

export function Change({ value, inverse = false }: { value: number | null; inverse?: boolean }) {
  if (value === null) return null;
  const good = inverse ? value < 0 : value > 0;
  const Icon = value > 0 ? TrendingUp : TrendingDown;
  return <span className={'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold tabular-nums ' +
    (value === 0 ? 'bg-panel-2 text-ink-muted' : good ? 'bg-[#dcfce7] text-[#005627]' : 'bg-danger-bg text-danger')}>
    {value !== 0 && <Icon size={14} aria-hidden />}{changeLabel(value)}
  </span>;
}

function summarize(data: Day[]) {
  const sum = (key: Exclude<keyof Day, 'day'>) => data.reduce((n, point) => n + point[key], 0);
  const sessions = sum('sessions'), eligible = sum('eligible');
  return {
    active: sum('active') / data.length, matches: sum('matches') / data.length,
    duration: sessions ? sum('seconds') / sessions / 60 : null,
    retention: eligible ? sum('returned') * 100 / eligible : null
  };
}

const indicators = [
  { key: 'active', label: 'Tài khoản hoạt động', icon: Users, hint: 'trung bình mỗi ngày', color: 'text-gold-500' },
  { key: 'matches', label: 'Trận đã hoàn tất', icon: Gamepad2, hint: 'trung bình mỗi ngày', color: 'text-[#2f5d7b]' },
  { key: 'duration', label: 'Thời lượng chơi', icon: Clock, hint: 'trung bình mỗi phiên', color: 'text-[#546250]' },
  { key: 'retention', label: 'Tỷ lệ quay lại sau 7 ngày', icon: BadgeCheck, hint: 'tính từ ngày đăng ký', color: 'text-gold-500' }
] as const;

function line(values: (number | null)[], max: number, width: number, height: number) {
  return values.map((v, i) => v === null ? '' :
    (values[i - 1] == null ? 'M' : 'L') + (width * i / (values.length - 1)) + ' ' + (height - height * v / max)).join(' ');
}

export function Telemetry({ data, to }: { data: Day[]; to: string }) {
  const days = data.length / 2;
  const current = data.slice(days), totals = summarize(current), previous = summarize(data.slice(0, days));
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold">Hoạt động người chơi</h2>
      <span className="text-xs text-ink-muted">{days} ngày gần nhất · So với {days} ngày liền trước · Giờ Việt Nam</span>
    </div>
    <div className={'grid gap-4 ' + (totals.duration === null ? 'md:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4')}>
      {indicators.map(({ key, label, icon: Icon, hint, color }) => {
        const value = totals[key], before = previous[key];
        if (key === 'duration' && value === null) return null;
        const points = current.map(day => summarize([day])[key]);
        const max = Math.max(1, ...points.map(n => n ?? 0));
        return <Link key={key} to={`${to}&indicator=${key}`} className="group rounded-2xl border border-[#d1c5b3] bg-panel p-4 transition-colors hover:border-gold-500 focus-visible:ring-2 focus-visible:ring-gold-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><span className={'rounded-lg bg-surface-2 p-2 ' + color}><Icon size={19} /></span>{label}<ArrowUpRight size={15} className="shrink-0 text-ink-muted group-hover:text-gold-500" aria-hidden /></h3>
            <Change value={value !== null && before ? (value - before) / before : null} />
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
            <div><strong className="text-2xl tabular-nums">{value === null ? '—' : key === 'retention' ? formatPercent(value) :
              formatDecimal(value) + (key === 'duration' ? ' phút' : '')}</strong>
              <p className="mt-1 text-xs text-ink-muted">{value === null ? 'Chưa đủ dữ liệu' : hint}</p></div>
            {value !== null && <svg className={color} width="82" height="34" viewBox="-2 -2 86 36" aria-hidden>
              <path d={line(points, max, 82, 32)} stroke="currentColor" strokeWidth="2" fill="none" strokeLinejoin="round" />
              {points.map((v, i) => v !== null && points[i-1] == null && points[i+1] == null &&
                <circle key={i} cx={82*i/(days-1)} cy={32-32*v/max} r="2" fill="currentColor" />)}
            </svg>}
          </div>
        </Link>;
      })}
    </div>
  </section>;
}

export function ActivityTrend({ data, to }: { data: Day[]; to: string }) {
  const max = Math.max(4, Math.ceil(Math.max(...data.map(d => Math.max(d.active, d.matches))) / 4) * 4);
  const matches = line(data.map(d => d.matches), max, 600, 160);
  const date = (day: Day) => day.day.slice(5).split('-').reverse().join('/');
  return <Link to={to} className="group min-w-0 rounded-2xl border border-[#d1c5b3] bg-panel p-5 transition-colors hover:border-gold-500 focus-visible:ring-2 focus-visible:ring-gold-500">
    <h2 className="flex items-center justify-between gap-2 text-lg font-bold">Xu hướng hoạt động người chơi ({data.length} ngày)<ArrowUpRight size={20} className="shrink-0 text-gold-500" aria-hidden /></h2>
    <p className="mt-1 text-xs text-ink-muted">Mỗi tài khoản được tính một lần mỗi ngày nếu có đăng nhập, hoàn tất trận đấu hoặc kết thúc phiên chơi.</p>
    <div className="my-4 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold"><span className="text-gold-500">━ Trận đã hoàn tất</span><span className="text-[#2f5d7b]">┅ Tài khoản hoạt động</span></div>
    <div className="flex gap-2 text-xs text-ink-muted">
      <div className="flex h-40 flex-col justify-between text-right tabular-nums">{[4,3,2,1,0].map(n => <span key={n} className="leading-none">{formatNumber(max*n/4)}</span>)}</div>
      <div className="min-w-0 flex-1">
        <svg viewBox="0 0 600 160" preserveAspectRatio="none" className="h-40 w-full overflow-visible" role="img" aria-label="Số trận và tài khoản hoạt động theo ngày">
          {[0,40,80,120,160].map(y => <path key={y} d={'M0 '+y+' H600'} stroke="#eae2d2" />)}
          <path d={matches + ' L600 160 H0 Z'} fill="#fff0d580" />
          <path d={matches} stroke="#805c00" strokeWidth="2.5" fill="none" vectorEffect="non-scaling-stroke" />
          <path d={line(data.map(d => d.active), max, 600, 160)} stroke="#2f5d7b" strokeWidth="2" strokeDasharray="5 4" fill="none" vectorEffect="non-scaling-stroke" />
          {data.map((day, i) => <rect key={day.day} x={Math.max(0,(i-.5)*600/(data.length-1))} width={(i === 0 || i === data.length-1 ? 300 : 600)/(data.length-1)} height={160} fill="transparent">
            <title>{date(day)} · {formatNumber(day.matches)} trận · {formatNumber(day.active)} tài khoản hoạt động</title>
          </rect>)}
        </svg>
        <div className="mt-2 flex justify-between">{[0,1,2,3].map(i => <span key={i}>{date(data[Math.round(i*(data.length-1)/3)]!)}</span>)}</div>
      </div>
    </div>
  </Link>;
}

export function DailyActivity() {
  const [params, setParams] = useSearchParams();
  const period = params.get('range') ?? params.get('period');
  const days = period === '7' || period === '90' ? Number(period) : period === 'all' ? 90 : 30;
  const selected = indicators.find(item => item.key === params.get('indicator'));
  const resource = useResource<Day[]>(signal => api.get('/admin/analytics/telemetry?days=' + days, signal), [days]);
  const data = resource.data?.slice(days).reverse() ?? [];
  const columns = indicators.filter(item => item.key !== 'duration' || data.some(day => day.sessions > 0));
  const selector = <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
    Chỉ số theo ngày
    <select className="input max-w-full sm:w-auto" value={selected?.key ?? ''} onChange={event => {
      const query = new URLSearchParams(params);
      if (event.target.value) query.set('indicator', event.target.value);
      else query.delete('indicator');
      query.delete('listPage');
      setParams(query);
    }}>
      <option value="">Bảng tổng hợp theo ngày</option>
      {indicators.filter(item => columns.includes(item) || item === selected).map(item =>
        <option key={item.key} value={item.key}>{item.label}</option>)}
    </select>
  </label>;
  if (selected) {
    return <>{selector}<DailyBreakdown indicator={selected.key} key={selected.key + days} data={data} days={days}
      loading={resource.loading} error={resource.error} reload={resource.reload} /></>;
  }
  const pages = Math.ceil(data.length / 10);
  const page = Math.min(pages || 1, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
  const go = (next: number) => {
    const query = new URLSearchParams(params);
    query.set('page', String(next));
    setParams(query);
  };
  return <section className="space-y-5">
    {selector}
    <StatisticsHeading icon={CalendarDays} title="Hoạt động người chơi theo ngày"
      description={`${days} ngày gần nhất · Giờ Việt Nam · Chọn một chỉ số trong bảng để xem chi tiết của ngày đó.`} />
    <StatisticsCard>
      {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> :
        resource.loading ? <Skeleton className="h-60 w-full" /> : !data.length ? <p>Chưa có dữ liệu trong kỳ</p> :
        <div className="table-scroll mb-4"><table className="data-table">
          <thead><tr><th>Ngày</th>{columns.map(({ key, label }) =>
            <th key={key} className="text-right">{label}</th>)}</tr></thead>
          <tbody>{data.slice((page - 1) * 10, page * 10).map(day => {
            const values = summarize([day]);
            const query = new URLSearchParams(params);
            query.set('indicator', 'active');
            query.set('date', day.day);
            query.delete('listPage');
            return <tr key={day.day} className="relative group"><th scope="row">
              <Link to={'?' + query} className="text-gold-500 hover:underline">
                {day.day.slice(0, 10).split('-').reverse().join('/')} <ArrowUpRight className="inline" size={14} aria-hidden />
              </Link>
            </th>
              {columns.map(({ key }) => {
                const value = values[key];
                query.set('indicator', key);
                return <td key={key} className="text-right">
                  {value === null ? '—' : <Link to={'?' + query} aria-label={day.day + ' · ' + indicators.find(i => i.key === key)?.label}
                    className="inline-block rounded-md px-2 py-1 font-semibold text-gold-500 hover:bg-surface-2 hover:underline">
                    {key === 'retention' ? formatPercent(value) : key === 'duration' ? formatDecimal(value) + ' phút' : formatNumber(value)}
                  </Link>}
                </td>;
              })}</tr>;
          })}</tbody>
        </table></div>}
      <Pager page={page} pages={pages} go={go} />
    </StatisticsCard>
  </section>;
}
