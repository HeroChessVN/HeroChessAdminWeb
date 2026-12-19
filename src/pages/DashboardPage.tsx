import { ArrowLeft, ArrowRight, BarChart3, ChevronDown, Download, LayoutGrid, Store, Clock, Coins, Crown, LogIn, MousePointer2, RefreshCw, ShieldX, ShoppingBag, Swords, Trophy, UserRoundX, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AnalyticsPeriodSelect } from '../components/AnalyticsPeriodSelect';
import { adminNavItems } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { periodQuery } from '../lib/analyticsPeriod';
import { api, buildQuery } from '../lib/api';
import { ActivityTrend, Change, Telemetry, changeLabel, type Day } from '../components/analytics/DashboardTelemetry';
import { formatCoin, formatDecimal, formatNumber, formatPercent } from '../lib/format';
import { hasPermission } from '../lib/permissions';
import { useResource } from '../lib/useResource';
import { useStatisticsSections } from './StatisticsLayout';

const metrics = [
  { key: 'bought', group: 'shop',
    title: 'Tướng được mua nhiều nhất', icon: ShoppingBag, unit: 'lượt mua', note: 'Số giao dịch mua tướng thành công.' },
  { key: 'picks', group: 'hero',
    title: 'Tướng được dùng nhiều nhất', icon: Swords, unit: 'lượt chọn', note: 'Mỗi đội người chơi chỉ tính một lượt cho mỗi tướng trong một trận hoàn tất.' },
  { key: 'online', group: 'player',
    title: 'Phiên trực tuyến dài nhất', icon: Clock, unit: '', note: 'Phiên kết nối liên tục dài nhất của mỗi người chơi, tính theo lúc ngắt kết nối. Chỉ có dữ liệu từ khi bắt đầu ghi phiên.' },
  { key: 'wins', group: 'player',
    title: 'Người chơi thắng nhiều nhất', icon: Trophy, unit: 'trận thắng', note: 'Số trận thắng ở tất cả chế độ, kể cả khi đấu với máy.' },
  { key: 'heroWins', group: 'hero',
    title: 'Tướng thắng nhiều nhất', icon: Crown, unit: 'trận thắng', note: 'Số lần tướng có mặt trong đội thắng của người chơi.' },
  { key: 'heroLosses', group: 'hero',
    title: 'Tướng thua nhiều nhất', icon: ShieldX, unit: 'trận thua', note: 'Số lần tướng có mặt trong đội thua của người chơi. Mỗi đội chỉ tính một lần mỗi trận.' },
  { key: 'losses', group: 'player',
    title: 'Người chơi thua nhiều nhất', icon: UserRoundX, unit: 'trận thua', note: 'Số trận thua ở tất cả chế độ, kể cả khi đấu với máy. Không tính trận hòa.' },
  { key: 'leastPicks', group: 'hero',
    title: 'Tướng ít được chọn nhất', icon: MousePointer2, unit: 'lượt chọn', note: 'Xếp từ ít đến nhiều lượt chọn trong các trận hoàn tất. Bao gồm tướng đang bật có 0 lượt chọn, loại trừ quân Tốt và tướng thử nghiệm.' },
  { key: 'played', group: 'player',
    title: 'Người chơi đấu nhiều nhất', icon: Users, unit: 'trận', note: 'Số trận đã hoàn tất ở tất cả chế độ.' },
  { key: 'revenue', group: 'shop',
    title: 'Tướng mang về nhiều xu nhất', icon: Coins, unit: 'xu', note: 'Tổng số xu người chơi đã chi để mua từng tướng.' },
  { key: 'logins', group: 'player',
    title: 'Người chơi đăng nhập nhiều nhất', icon: LogIn, unit: 'lượt', note: 'Số lần đăng nhập thành công kể từ khi hệ thống ghi nhận đăng nhập.' }
] as const;
type Metric = typeof metrics[number];
type Leader = { metric: string; label: string; uid?: string | null; previousScore?: string | null; score: string; rank: number; total: number; ratio?: number | null; tied: number };
const cardsPerPage = 4;

const groups = {
  hero: { label: 'Tướng', icon: Swords, hint: 'Thắng, thua và lượt chọn', color: 'text-gold-500', badge: 'bg-[#ffefd3] text-[#765300]' },
  player: { label: 'Người chơi', icon: Trophy, hint: 'Thành tích và thời lượng', color: 'text-[#2f5d7b]', badge: 'bg-[#d8edfc] text-[#234d69]' },
  shop: { label: 'Cửa hàng', icon: Store, hint: 'Lượt mua và doanh thu', color: 'text-[#546250]', badge: 'bg-[#e0edd9] text-[#40543c]' }
} as const;
type Group = keyof typeof groups;
const groupKeys = Object.keys(groups) as Group[];
const ratios: Record<string, string> = {
  wins: 'Tỷ lệ thắng', heroWins: 'Tỷ lệ thắng', losses: 'Tỷ lệ thua', heroLosses: 'Tỷ lệ thua',
  picks: 'Tỷ lệ chọn', leastPicks: 'Tỷ lệ chọn', bought: 'Tỷ trọng lượt mua', revenue: 'Tỷ trọng xu',
  played: 'Tỷ trọng lượt tham gia', logins: 'Tỷ trọng đăng nhập'
};

function LeaderName({ row }: { row: Leader }) {
  return <>
    <strong className="block break-words">{row.label}</strong>
    {row.uid && <span className="mt-1 block font-mono text-xs font-normal text-ink-muted">Mã người chơi · {row.uid}</span>}
  </>;
}

function highlights(rows: Leader[]) {
  return metrics.flatMap(item => {
    const row = rows.find(entry => entry.metric === item.key);
    if (!row) return [];
    const previous = BigInt(row.previousScore ?? '0');
    const change = previous > 0n ? Number(BigInt(row.score) - previous) / Number(previous) : null;
    const isLoss = item.key === 'losses' || item.key === 'heroLosses';
    return [{ item, row, change, isLoss }];
  }).sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0));
}

function scoreLabel(metric: Metric, score: string) {
  if (metric.key !== 'online') return formatCoin(score) + ' ' + metric.unit;
  const seconds = Number(score);
  return [formatNumber(Math.floor(seconds / 3600)) + ' giờ', Math.floor(seconds / 60) % 60 + ' phút', seconds % 60 + ' giây']
    .filter(value => !value.startsWith('0 ')).join(' ');
}

export function DashboardPage() {
  const { permissions } = useAuth();
  const sections = useStatisticsSections();
  const tasks = adminNavItems.filter(item => item.to !== '/' && item.to !== '/statistics' && hasPermission(permissions, item.domain));
  const { period, group, page } = useRankingParams();
  return <div className="mx-auto max-w-7xl space-y-5">
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d1c5b3] bg-panel p-2">
      <nav aria-label="Thống kê chi tiết" className="grid w-full grid-cols-2 gap-1 md:flex md:w-auto md:flex-1 md:flex-wrap">
        {sections.map(({ path, label, icon: Icon }) => <Link key={path}
          to={path === '/statistics/rankings' ? path + buildQuery({ period, group, fromPage: page }) : path}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-surface-2 hover:text-gold-500">
          <Icon size={17} className="shrink-0 text-gold-500" aria-hidden />{label}
        </Link>)}
      </nav>
      {tasks.length > 0 && <details className="relative ml-auto" onKeyDown={event => {
        if (event.key === 'Escape') {
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }
      }} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm font-semibold text-gold-500">
          <LayoutGrid size={16} aria-hidden /> Tác vụ quản trị <ChevronDown size={15} aria-hidden />
        </summary>
        <nav aria-label="Tác vụ quản trị" className="absolute right-0 z-20 mt-2 grid w-56 rounded-xl border border-border bg-panel p-2 shadow-lg">
          {tasks.map(({ to, label, icon: Icon }) => <Link key={to} to={to}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink-muted hover:bg-panel-2 hover:text-ink">
            <Icon size={16} aria-hidden />{label}
          </Link>)}
        </nav>
      </details>}
    </div>
    <Overview />
  </div>;
}

type Highlight = ReturnType<typeof highlights>[number];

function exportCsv(cards: Highlight[], days: Day[], period: string) {
  const safeText = (value: string) => /^\s*[=+@-]/.test(value) ? "'" + value : value;
  const escape = (value: string) => '"' + value.replaceAll('"', '""') + '"';
  const lines = [
    ['Nhóm', 'Chỉ số', 'Dẫn đầu', 'Mã người chơi', 'Kết quả', 'Kỳ trước', 'Biến động', 'Tỷ lệ'],
    ...cards.map(({ row, item, change }) => [groups[item.group].label, item.title, safeText(row.label), safeText(row.uid ?? ''),
      scoreLabel(item, row.score), row.previousScore ? scoreLabel(item, row.previousScore) : '',
      change === null ? '' : changeLabel(change), formatPercent(row.ratio)]),
    [], ['Ngày', 'Tài khoản hoạt động', 'Trận hoàn tất', 'Số phiên', 'Số phút trung bình mỗi phiên', 'Tỷ lệ quay lại sau 7 ngày'],
    ...days.map(d => [d.day.split('-').reverse().join('/'), formatNumber(d.active), formatNumber(d.matches),
      formatNumber(d.sessions), d.sessions ? formatDecimal(d.seconds / d.sessions / 60) : '',
      d.eligible ? formatPercent(d.returned * 100 / d.eligible) : ''])
  ];
  const csv = lines.map(row => row.map(escape).join(';')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = 'hero-chess-' + period + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Spotlight({ card, to }: { card: Highlight; to: string }) {
  const { row, item, change, isLoss } = card;
  const group = groups[item.group];
  return <Link to={to} className="group flex min-w-0 flex-col gap-4 rounded-2xl border border-[#d1c5b3] bg-panel p-5 transition-colors hover:border-gold-500">
    <div className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 items-start gap-3">
        <span className={'grid size-11 shrink-0 place-items-center rounded-lg ' + group.badge}><item.icon size={24} aria-hidden /></span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold leading-tight">{item.title}</h3>
            <span className={'rounded-full px-2 py-1 text-xs font-semibold ' + group.badge}>{group.label}</span>
          </div>
          {row.previousScore != null && <p className="mt-1 text-xs text-ink-muted">Kỳ trước · {scoreLabel(item, row.previousScore)}</p>}
        </div>
      </div>
      <Change value={change} inverse={isLoss} />
    </div>
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0 text-2xl"><LeaderName row={row} /></div>
        {row.ratio != null && <span className={'text-sm font-semibold tabular-nums ' + group.color}>{ratios[item.key]} {formatPercent(row.ratio)}</span>}
      </div>
      {row.tied > 1 && <p className="text-sm text-ink-muted">{formatNumber(row.tied)} {row.uid ? 'người chơi' : 'tướng'} đồng hạng</p>}
      {row.ratio != null && <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-[#f6eddd]">
        <div className={'h-full rounded-full bg-current ' + group.color} style={{ width: row.ratio + '%' }} />
      </div>}
    </div>
    <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
      <span className={'font-bold tabular-nums ' + group.color}>{scoreLabel(item, row.score)}</span>
      <span className="inline-flex items-center gap-2 rounded-lg border border-gold-500/50 px-3 py-2 text-sm font-semibold text-gold-500 group-hover:bg-gold-500 group-hover:text-white">
        Chi tiết <ArrowRight size={15} aria-hidden />
      </span>
    </div>
  </Link>;
}

function useRankingParams() {
  const [params, setParams] = useSearchParams();
  const selected = params.get('period');
  const period = selected === '7' || selected === '90' || selected === 'all' ? selected : '30';
  const group = groupKeys.find(key => key === params.get('group')) ?? 'all';
  const requested = Number(params.get('page'));
  const page = Number.isInteger(requested) && requested > 0 && requested <= 2147483647 ? requested : 1;
  return { params, setParams, period, group, page } as const;
}

function Pager({ page, pages, go }: { page: number; pages: number; go: (p: number) => void }) {
  return pages > 1 ? <nav aria-label="Phân trang" className="flex items-center justify-center gap-3">
    <Button disabled={page <= 1} onClick={() => go(page - 1)}>Trước</Button>
    <span aria-live="polite" className="text-sm tabular-nums">Trang {formatNumber(page)} / {formatNumber(pages)}</span>
    <Button disabled={page >= pages} onClick={() => go(page + 1)}>Sau</Button>
  </nav> : null;
}

function Overview() {
  const { period, setParams, group, page: requested } = useRankingParams();
  const days = period === 'all' ? 90 : Number(period);
  const telemetry = useResource<Day[]>(signal => api.get('/admin/analytics/telemetry?days=' + days, signal), [period]);
  const resource = useResource<Leader[]>(signal => api.get('/admin/analytics/leaders' + buildQuery(periodQuery(period)), signal), [period]);
  const data = telemetry.loading || telemetry.error ? [] : telemetry.data ?? [];
  const daily = data.slice(days);
  const cards = highlights(resource.loading || resource.error ? [] : resource.data ?? []);
  const visible = group === 'all' ? cards : cards.filter(c => c.item.group === group);
  const pages = Math.ceil(visible.length / cardsPerPage);
  const page = Math.min(requested, pages || 1);
  const summary = visible.filter(c => c.change !== null).slice(0, 4);
  const count = (key: Group | 'all') => key === 'all' ? cards.length : cards.filter(c => c.item.group === key).length;
  const activity = '/statistics/players' + buildQuery({ period, group, fromPage: page, view: 'daily' });
  const route = (metric: string, fromPage = page) => '/statistics/rankings' + buildQuery({ period, group, metric, fromPage });
  return <div className="space-y-7">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gold-500 text-white"><BarChart3 /></span>
        <div>
          <h2 className="text-2xl font-bold">Thống kê nổi bật</h2>
          <p className="text-sm text-ink-muted">{period === 'all' ? 'Xếp hạng toàn bộ thời gian · Hoạt động trong 90 ngày gần nhất' :
            'Các chỉ số dẫn đầu được xếp theo mức thay đổi so với ' + period + ' ngày liền trước.'}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap rounded-lg bg-[#f6eddd] p-1" role="group" aria-label="Thời gian">
          {(['30','7','90','all'] as const).map(p => <button key={p} aria-pressed={period === p}
            className={'rounded-md px-3 py-2 text-sm font-semibold ' + (period === p ? 'bg-panel shadow-sm' : 'text-ink-muted hover:bg-white/50')}
            onClick={() => setParams({ period: p, group })}>{p === 'all' ? 'Toàn bộ' : p + ' ngày'}</button>)}
        </div>
        <Button aria-label="Làm mới" title="Làm mới" disabled={resource.loading || telemetry.loading}
          onClick={() => { resource.reload(); telemetry.reload(); }}><RefreshCw size={16} /></Button>
        <Button variant="primary" icon={<Download size={16} />} disabled={resource.loading || telemetry.loading || (!visible.length && !daily.length)}
          onClick={() => exportCsv(visible, daily, period)}>Tải báo cáo (.csv)</Button>
      </div>
    </header>
    {telemetry.error ? <ErrorState error={telemetry.error} onRetry={telemetry.reload} /> :
      telemetry.loading ? <Skeleton className="h-36 w-full" /> : data.length > 0 && <Telemetry data={data} to={activity} />}
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Phân loại mục nổi bật</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Phân loại mục nổi bật">
        {(['all', ...groupKeys] as const).map(key => {
          const { icon: Icon, label } = key === 'all' ? { icon: LayoutGrid, label: 'Tất cả' } : groups[key];
          return <button key={key} aria-pressed={group === key} onClick={() => setParams({ period, group: key })}
            className={'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ' +
              (group === key ? 'border-gold-500 bg-gold-500 text-white' : 'border-[#d1c5b3] bg-panel hover:border-gold-500')}>
            <Icon size={17} />{label} ({count(key)})
          </button>;
        })}
      </div>
      <div className="hidden gap-3 md:grid md:grid-cols-3">
        {groupKeys.map(key => {
          const { icon: Icon, label, hint, badge, color } = groups[key];
          return <button key={key} onClick={() => setParams({ period, group: key })} aria-pressed={group === key}
            className={'flex flex-wrap items-center gap-3 rounded-xl border bg-panel p-4 text-left hover:border-gold-500 ' +
              (group === key ? 'border-gold-500 ring-1 ring-gold-500' : 'border-[#d1c5b3]')}>
            <span className={'grid size-10 place-items-center rounded-lg ' + badge}><Icon size={21} /></span>
            <span className="flex-1"><strong>Nhóm {label}</strong><span className="block text-xs text-ink-muted">{hint}</span></span>
            <span className={'text-sm font-semibold ' + color}>{count(key)} mục</span>
          </button>;
        })}
      </div>
      {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> :
        resource.loading ? <Skeleton className="h-60 w-full" /> : !visible.length ? <p>Chưa có dữ liệu trong kỳ</p> :
        <div className="grid gap-5 lg:grid-cols-2">
          {visible.slice((page-1)*cardsPerPage, page*cardsPerPage).map(card =>
            <Spotlight key={card.item.key} card={card} to={route(card.item.key)} />)}
        </div>}
      <Pager page={page} pages={pages} go={p => setParams({ period, group, page: String(p) })} />
    </section>
    <div className={daily.length && summary.length ? "grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : "grid"}>
      {daily.length > 0 && <ActivityTrend data={daily} to={activity} />}
      {summary.length > 0 && <section className="min-w-0 rounded-2xl border border-[#d1c5b3] bg-panel p-5">
        <h2 className="mb-4 text-lg font-bold">Tóm tắt biến động theo nhóm</h2>
        <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Đối tượng</th><th>Nhóm</th><th>Biến động</th></tr></thead>
          <tbody>{summary.map(card => {
            const { row, item, change, isLoss } = card;
            return (
            <tr key={item.key} className="group relative hover:bg-surface-2 focus-within:bg-surface-2"><td><Link className="font-semibold after:absolute after:inset-0 group-hover:text-gold-500 focus-visible:after:ring-2 focus-visible:after:ring-gold-500" to={route(item.key, Math.floor(visible.indexOf(card) / cardsPerPage) + 1)}>
              {row.label}<span className="block text-xs font-normal text-ink-muted">{item.title}</span></Link></td>
              <td>{groups[item.group].label}</td><td><span className="flex items-center justify-between gap-2"><Change value={change} inverse={isLoss} /><ArrowRight size={15} aria-hidden className="text-gold-500 transition-transform group-hover:translate-x-0.5" /></span></td></tr>);
          })}</tbody>
        </table></div>
      </section>}
    </div>
  </div>;
}

export function RankingsPage() {
  const { params, setParams, period, group, page } = useRankingParams();
  const metric = metrics.find(item => item.key === params.get('metric')) ?? metrics[0];
  const origin = params.get('fromPage') ?? '1';
  const query = { period, group, metric: metric.key, fromPage: origin };
  const resource = useResource<Leader[]>(signal => api.get('/admin/analytics/leaders' +
    buildQuery({ ...periodQuery(period), metric: metric.key, page }), signal), [period, metric.key, page]);
  const rows = resource.data ?? [];
  const pages = Math.ceil((rows[0]?.total ?? 0) / 10);
  return <section className="space-y-4">
    <Link className="inline-flex items-center gap-2 text-sm font-semibold text-gold-500 hover:underline"
      to={'/' + buildQuery({ period, group, page: origin })}>
      <ArrowLeft size={15} /> Về trang tổng quan
    </Link>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <select aria-label="Bảng xếp hạng" className="input max-w-full sm:w-auto" value={metric.key}
        onChange={event => setParams({ ...query, metric: event.target.value })}>
        {metrics.map(item => <option key={item.key} value={item.key}>{item.title}</option>)}
      </select>
      <div className="flex flex-wrap items-center gap-2">
        <AnalyticsPeriodSelect value={period} onChange={value => setParams({ ...query, period: value })} />
        <Button icon={<RefreshCw size={15} />} onClick={resource.reload} disabled={resource.loading}>Làm mới</Button>
      </div>
    </div>
    <p className="text-sm text-ink-muted">{metric.note} Không tính tài khoản khách.</p>
    {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} />
      : resource.loading ? <Skeleton className="h-60 w-full" />
      : rows.length ? <div className="table-scroll rounded-xl border border-border bg-panel">
        <table className="data-table">
          <thead><tr><th>Hạng</th><th>{rows[0]?.uid ? 'Người chơi' : 'Tướng'}</th>
            <th className="text-right">Kết quả</th></tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index}>
            <td className="font-semibold text-gold-500">#{formatNumber(row.rank)}</td><td><LeaderName row={row} /></td>
            <td className="text-right font-semibold tabular-nums">{scoreLabel(metric, row.score)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="rounded-xl border border-border bg-panel p-6 text-center">
        {page === 1 ? 'Chưa có dữ liệu trong kỳ' : <Button onClick={() => setParams(query)}>Về trang đầu</Button>}
      </div>}
    {!resource.loading && !resource.error && <Pager page={page} pages={pages} go={p => setParams({ ...query, page: String(p) })} />}
  </section>;
}
