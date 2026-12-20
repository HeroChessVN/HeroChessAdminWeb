import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Search, Users, Gamepad2, BadgeCheck, Clock } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { api, buildQuery } from '../../lib/api';
import { formatDateTime, formatNumber, formatPercent, formatDecimal, initials } from '../../lib/format';
import { hasPermission, PERMISSION_ANALYTICS, PERMISSION_PLAYER } from '../../lib/permissions';
import { useResource } from '../../lib/useResource';
import { PlayerDetailDrawer } from '../players/PlayerDetailDrawer';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';
import { Button } from '../ui/Button';
import { Pager, StatisticsCard, StatisticsHeading } from './StatisticsUI';
import { matchLabel } from '../../lib/matchLabels';
import { MatchDetailDrawer } from '../matches/MatchDetailDrawer';
import type { Day } from './DashboardTelemetry';

type Account = {
  playerId: string; displayName: string; uid: string; matches: number; logins: number;
  sessions: number; seconds: number | null; lastActivity: string; total: number;
};

const dateLabel = (date: string) => date.split('-').reverse().join('/');

function duration(seconds: number | null) {
  if (seconds == null) return '—';
  if (seconds < 60) return formatNumber(Math.floor(seconds)) + ' giây';
  const hours = Math.floor(seconds / 3600);
  return (hours ? formatNumber(hours) + ' giờ ' : '') + Math.floor(seconds % 3600 / 60) + ' phút';
}

const charts = {
  active: { icon: Users, title: 'Tài khoản hoạt động', unit: 'tài khoản', value: (d: Day) => d.active,
    description: 'Mỗi người chơi được tính một lần trong ngày nếu đăng nhập, hoàn tất trận hoặc kết thúc phiên chơi.' },
  matches: { icon: Gamepad2, title: 'Trận đã hoàn tất', unit: 'trận', value: (d: Day) => d.matches,
    description: 'Mỗi trận được tính một lần theo ngày kết thúc, kể cả khi có hai người chơi.' },
  duration: { icon: Clock, title: 'Thời lượng chơi', unit: 'phút mỗi phiên', value: (d: Day) => d.sessions ? d.seconds / d.sessions / 60 : null,
    description: 'Thời lượng trung bình của các phiên kết thúc trong ngày. Dấu gạch ngang nghĩa là chưa ghi nhận phiên.' },
  retention: { icon: BadgeCheck, title: 'Tỷ lệ quay lại sau 7 ngày', unit: '', value: (d: Day) => d.eligible ? d.returned * 100 / d.eligible : null,
    description: 'Trong số tài khoản đăng ký đúng 7 ngày trước, tỷ lệ có hoạt động trong ngày đã chọn. Dấu gạch ngang nghĩa là không có tài khoản đăng ký đúng 7 ngày trước.' }
} as const;
type Indicator = keyof typeof charts;
type RosterKind = Exclude<Indicator, 'matches'>;

export function DailyBreakdown({ indicator, data, days, loading, error, reload }: {
  indicator: Indicator;
  data: Day[]; days: number; loading: boolean; error: unknown; reload: () => void;
}) {
  const { permissions } = useAuth();
  const [params, setParams] = useSearchParams();
  const metric = charts[indicator];
  const selected = data.find(d => d.day === params.get('date')) ??
    data.find(d => (metric.value(d) ?? 0) > 0) ?? data.find(d => metric.value(d) !== null) ?? data[0];
  const index = selected ? data.indexOf(selected) : -1;
  const max = Math.max(1, ...data.map(d => metric.value(d) ?? 0));
  const chart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = chart.current;
    const bar = el?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (el && bar) el.scrollLeft = bar.offsetLeft - (el.clientWidth - bar.offsetWidth) / 2;
  }, [selected?.day, loading, days]);

  function update(date?: string, range = days) {
    const next = new URLSearchParams(params);
    next.set('range', String(range));
    if (range !== days) next.delete('page');
    next.delete('listPage');
    if (date) next.set('date', date);
    else next.delete('date');
    setParams(next);
  }

  return <section className="space-y-5">
    <StatisticsHeading icon={metric.icon} title={metric.title + " theo ngày"} description={metric.description}>
      <div role="group" aria-label="Khoảng thời gian" className="flex rounded-lg bg-[#f6eddd] p-1">
        {[7, 30, 90].map(n => <button key={n} aria-pressed={days === n}
          onClick={() => update(undefined, n)}
          className={'rounded-md px-3 py-2 text-sm font-semibold ' + (days === n ? 'bg-panel shadow-sm' : 'text-ink-muted hover:bg-white/50')}>
          {n} ngày
        </button>)}
      </div>
    </StatisticsHeading>
    {error ? <ErrorState error={error} onRetry={reload} /> : loading ? <Skeleton className="h-60 w-full" /> :
      !selected ? <p>Chưa có dữ liệu trong kỳ.</p> : <>
        <StatisticsCard title={metric.title + " · " + days + " ngày"} description="Chọn một cột để xem danh sách của ngày đó theo giờ Việt Nam."
          actions={<div className="flex flex-wrap items-center gap-1">
            <Button aria-label="Ngày trước" disabled={index === data.length - 1} onClick={() => update(data[index + 1]!.day)}><ChevronLeft size={16} /></Button>
            <input aria-label="Ngày hoạt động" className="input min-w-0 w-auto text-sm" type="date" min={data[data.length - 1]?.day}
              max={data[0]?.day} value={selected.day} onChange={e => {
                if (data.some(d => d.day === e.target.value)) update(e.target.value);
              }} />
            <Button aria-label="Ngày sau" disabled={index === 0} onClick={() => update(data[index - 1]!.day)}><ChevronRight size={16} /></Button>
          </div>}>
          <div ref={chart} className="relative flex gap-1 overflow-x-auto pb-2" role="group" aria-label="Chọn ngày trên biểu đồ">
            {[...data].reverse().map(d => {
              const chosen = d.day === selected.day;
              const label = dateLabel(d.day);
              const value = metric.value(d);
              const formatted = value === null ? '—' : indicator === 'retention' ? formatPercent(value) : formatDecimal(value);
              const detail = value === null ? 'Chưa có dữ liệu' : (formatted + ' ' + metric.unit).trim();
              return <button key={d.day} aria-pressed={chosen} title={label + ' · ' + detail}
                aria-label={label + ', ' + detail} onClick={() => update(d.day)}
                className={'group flex h-48 min-w-12 flex-1 flex-col items-center justify-end rounded-lg px-1 py-2 text-xs tabular-nums focus-visible:outline-offset-[-2px] ' +
                  (chosen ? 'bg-[#fff5df] font-bold text-gold-500' : 'text-ink-muted hover:bg-surface-2')}>
                <span className="mb-1">{formatted}</span>
                <span className={'w-3/4 max-w-10 rounded-t-md ' + (chosen ? 'bg-gold-500' : 'bg-[#82a6bd] group-hover:bg-[#2f5d7b]')}
                  style={{ height: Math.max(3, 122 * (value ?? 0) / max) }} />
                <span className="mt-2">{label.slice(0,5)}</span>
              </button>;
            })}
          </div>
        </StatisticsCard>
        {indicator === 'matches' ? (hasPermission(permissions, PERMISSION_ANALYTICS)
          ? <CompletedGames key={selected.day} day={selected} />
          : <p className="text-sm text-ink-muted">Bạn cần quyền Thống kê để xem từng trận đấu.</p>)
          : hasPermission(permissions, PERMISSION_PLAYER)
          ? <Roster key={indicator + selected.day} day={selected} indicator={indicator} />
          : <p className="text-sm text-ink-muted">Bạn cần quyền xem người chơi để mở danh sách tài khoản.</p>}
      </>}
  </section>;
}

function useListFilters() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const [searchPage, setSearchPage] = useState(1);
  const requested = Number(params.get('listPage'));
  const page = search ? searchPage : Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  function setPage(value: number) {
    if (search) return setSearchPage(value);
    const next = new URLSearchParams(params);
    if (value === 1) next.delete('listPage');
    else next.set('listPage', String(value));
    setParams(next);
  }
  function filter(text: string) {
    setSearch(text.trim());
    setSearchPage(1);
    if (params.has('listPage')) setPage(1);
  }
  const actions = <form className="flex min-w-0 flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); filter(input); }}>
    <input className="input min-w-0 flex-1 text-sm sm:w-60" type="search" aria-label="Tên hoặc mã người chơi" placeholder="Tên hoặc mã người chơi"
      maxLength={100} value={input} onChange={e => { setInput(e.target.value); if (!e.target.value) filter(''); }} />
    <Button type="submit" icon={<Search size={15} />}>Tìm</Button>
  </form>;
  return { search, page, setPage, actions };
}

function Roster({ day, indicator }: { day: Day; indicator: RosterKind }) {
  const { search, page, setPage, actions } = useListFilters();
  const [profile, setProfile] = useState<string | null>(null);
  const result = useResource<Account[]>(signal => api.get('/admin/analytics/players/active' +
    buildQuery({ date: day.day, indicator, page, query: search || undefined }), signal), [day.day, indicator, page, search]);
  const rows = result.data ?? [];
  const total = rows[0]?.total ?? 0;
  const heading = indicator === 'retention' ? 'Người chơi quay lại' : indicator === 'duration' ? 'Người chơi có phiên kết thúc' : 'Người chơi';
  const summary = indicator === 'retention' ? formatNumber(day.returned) + ' người quay lại / ' + formatNumber(day.eligible) + ' người đủ điều kiện' :
    indicator === 'duration' ? formatNumber(day.sessions) + ' phiên · ' + duration(day.seconds) + ' tổng cộng' : formatNumber(day.active) + ' tài khoản hoạt động';
  return <StatisticsCard title={heading + ' ngày ' + dateLabel(day.day)}
    description={summary + (search && !result.loading && !result.error ? ' · ' + formatNumber(total) + ' kết quả' : '')}
    actions={actions}>
    {result.error ? <ErrorState error={result.error} onRetry={result.reload} /> :
      result.loading ? <Skeleton className="h-32 w-full" /> : !rows.length && page > 1 ?
        <Button onClick={() => setPage(1)}>Về trang đầu</Button> : !rows.length ?
        <p className="py-6 text-center text-sm text-ink-muted">{search ? 'Không tìm thấy người chơi phù hợp.' : 'Không có người chơi thuộc nhóm này trong ngày đã chọn.'}</p> : <>
        <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Người chơi</th><th className="text-right">Lượt đăng nhập</th><th className="text-right">Trận hoàn tất</th>
            {indicator === 'duration' && <th className="text-right">Số phiên</th>}<th className="text-right">Thời lượng</th><th className="text-right">Hoạt động gần nhất</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.playerId} className="group relative focus-within:bg-surface-2">
            <td><button onClick={() => setProfile(row.playerId)} className="flex items-center gap-3 text-left after:absolute after:inset-0 group-hover:text-gold-500">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 font-bold text-gold-500">{initials(row.displayName)}</span>
              <span className="min-w-28 break-words font-semibold">{row.displayName}
                <span className="block font-mono text-xs font-normal text-ink-muted">Mã · {row.uid}</span></span>
            </button></td>
            <td className="text-right">{formatNumber(row.logins)}</td><td className="text-right">{formatNumber(row.matches)}</td>
            {indicator === 'duration' && <td className="text-right">{formatNumber(row.sessions)}</td>}
            <td className="whitespace-nowrap text-right">{duration(row.seconds)}</td>
            <td><span className="flex items-center justify-end gap-3">{formatDateTime(row.lastActivity).split(' ')[0]}<ArrowRight size={16} className="text-gold-500" /></span></td>
          </tr>)}</tbody>
        </table></div>
        <p className="my-3 text-xs text-ink-muted">Thời lượng là tổng thời gian chơi của những lần kết nối kết thúc trong ngày. Dấu gạch ngang nghĩa là chưa ghi nhận phiên.</p>
        <Pager page={page} pages={Math.ceil(total / 10)} go={setPage} />
      </>}
    {profile && <PlayerDetailDrawer playerId={profile} writable={false} onClose={() => setProfile(null)} onChanged={result.reload} />}
  </StatisticsCard>;
}

type Game = { id: string; mode: string; result: string | null; red: string | null; black: string | null; endedAt: string; total: number };

function CompletedGames({ day }: { day: Day }) {
  const { search, page, setPage, actions } = useListFilters();
  const [matchId, setMatchId] = useState<string | null>(null);
  const result = useResource<Game[]>(signal => api.get('/admin/analytics/players/completed-games' +
    buildQuery({ date: day.day, page, query: search || undefined }), signal), [day.day, page, search]);
  const rows = result.data ?? [];
  const total = rows[0]?.total ?? 0;
  return <StatisticsCard title={'Trận kết thúc ngày ' + dateLabel(day.day)} actions={actions}
    description={formatNumber(day.matches) + ' trận' + (search && !result.loading && !result.error ? ' · ' + formatNumber(total) + ' kết quả' : '')}>
    {result.error ? <ErrorState error={result.error} onRetry={result.reload} /> :
      result.loading ? <Skeleton className="h-32 w-full" /> : !rows.length && page > 1 ?
        <Button onClick={() => setPage(1)}>Về trang đầu</Button> : !rows.length ?
        <p className="py-6 text-center text-sm text-ink-muted">Không có trận phù hợp.</p> : <>
        <div className="table-scroll mb-4"><table className="data-table">
          <thead><tr><th>Kết thúc</th><th>Chế độ</th><th>Phe Đỏ</th><th>Phe Đen</th><th>Kết quả</th><th>Thao tác</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.id} className="relative focus-within:bg-surface-2">
            <td>{formatDateTime(row.endedAt).split(' ')[0]}</td><td>{matchLabel('mode', row.mode)}</td>
            <td>{row.red ?? '—'}</td><td>{row.black ?? '—'}</td><td>{matchLabel('result', row.result)}</td>
            <td><button className="flex items-center gap-2 whitespace-nowrap font-semibold text-gold-500 after:absolute after:inset-0"
              onClick={() => setMatchId(row.id)}>Chi tiết <ArrowRight size={15} /></button></td>
          </tr>)}</tbody>
        </table></div>
        <Pager page={page} pages={Math.ceil(total / 10)} go={setPage} />
      </>}
    {matchId && <MatchDetailDrawer matchId={matchId} onClose={() => setMatchId(null)} />}
  </StatisticsCard>;
}
