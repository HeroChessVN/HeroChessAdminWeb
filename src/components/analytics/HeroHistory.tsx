import { balanceParams, balanceLink, useBalanceScroll } from '../../lib/balanceNavigation';
import { useAuth } from '../../auth/AuthContext';
import { hasPermission, PERMISSION_READ } from '../../lib/permissions';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, RefreshCw, Search, Swords, Trophy, ShieldX, Equal, Percent } from 'lucide-react';
import { api, buildQuery } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { periodQuery, type AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { formatDateTime, formatNumber, formatPercent } from '../../lib/format';
import { matchLabel } from '../../lib/matchLabels';
import { AnalyticsPeriodSelect } from '../AnalyticsPeriodSelect';
import { Button } from '../ui/Button';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';
import { MatchDetailDrawer } from '../matches/MatchDetailDrawer';
import { Metric, Pager, StatisticsCard, StatisticsHeading } from './StatisticsUI';

type Side = {
  side: string; displayName: string | null; uid: string | null;
  pieces: { id: string; name: string; count: number; canViewHistory: boolean }[];
  skills: string[];
};
type History = {
  heroName: string; total: number; wins: number; losses: number; draws: number; page: number; pageSize: number;
  items: { id: string; endedAt: string | null; result: string | null; sides: Side[] }[];
};

function HistorySummary({ data, onFilter }: { data: History; onFilter: (query: URLSearchParams) => void }) {
  const [params] = useSearchParams();
  const selected = params.get('outcome') ?? '';
  function selectOutcome(outcome: string) {
    const next = new URLSearchParams(params);
    next.delete('matchPage');
    if (outcome) next.set('outcome', outcome);
    else next.delete('outcome');
    onFilter(next);
  }
  const { total, wins, losses, draws } = data;
  const cards = [
    { key: '', label: 'Tổng số trận', icon: Swords, count: total },
    { key: 'win', label: 'Thắng', icon: Trophy, count: wins },
    { key: 'loss', label: 'Thua', icon: ShieldX, count: losses },
    { key: 'draw', label: 'Hòa', icon: Equal, count: draws }
  ];
  const decided = wins + losses + draws;
  return <section aria-label="Thống kê theo bộ lọc" aria-live="polite" className="space-y-2">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {cards.map(({ key, label, icon, count }) => (
        <div key={key} className="relative min-w-0">
          <Metric icon={icon} label={label} value={formatNumber(count)} />
          <button type="button" aria-pressed={selected === key}
            aria-label={label + ' · ' + formatNumber(count)}
            title={key ? 'Chỉ xem trận ' + label.toLowerCase() : 'Bỏ lọc kết quả'}
            onClick={() => selectOutcome(key)}
            className="absolute inset-0 cursor-pointer rounded-2xl transition-colors hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-500 aria-pressed:bg-gold-500/10 aria-pressed:ring-2 aria-pressed:ring-gold-500" />
        </div>
      ))}
      <div className="col-span-2 lg:col-span-1">
        <Metric icon={Percent} label="Tỷ lệ thắng" value={formatPercent(decided ? wins * 100 / decided : null)} />
      </div>
    </div>
    {total > decided && <p className="text-sm text-ink-muted">
      Có {formatNumber(total - decided)} trận cả hai bên cùng chọn tướng và chưa xác định bên để tính thắng thua.
      {' '}Tỷ lệ thắng tính trên {formatNumber(decided)} trận còn lại, kể cả trận hòa.
    </p>}
  </section>;
}

function Lineup({ side, hero, heroName }: { side: Side; hero: string; heroName: string }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const base = balanceParams(params, location.pathname === '/' ? 'overview' : 'heroes');
  const red = side.side === 'red';
  const picked = side.pieces.some(p => p.id === hero);
  return <div className="min-w-0 rounded-xl border border-[#e4dccc] p-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <span className={'text-xs font-bold uppercase tracking-wide ' + (red ? 'text-red-700' : 'text-ink-muted')}>{red ? 'Phe Đỏ' : 'Phe Đen'}</span>
        <p className="break-words text-base font-bold">{side.displayName || 'Chưa rõ người chơi'}</p>
        {side.uid && <p className="break-all font-mono text-xs text-ink-muted">Mã {side.uid}</p>}
      </div>
      {picked && <span className="rounded-md bg-surface-2 px-2 py-1 text-xs font-bold text-gold-500">Có chọn tướng</span>}
    </div>
    <ul className="mt-3 flex flex-wrap gap-1.5 text-sm" aria-label="Đội hình">
      {side.pieces.map(piece => {
        const label = piece.name + (piece.count > 1 ? ' × ' + formatNumber(piece.count) : '');
        if (piece.id === hero || !piece.canViewHistory) {
          return <li key={piece.id} className={'rounded-md px-2 py-1 ' +
            (piece.id === hero ? 'bg-gold-500 font-bold text-white' : 'bg-surface-2')}>{label}</li>;
        }
        const target = new URLSearchParams(base);
        target.set('hero', piece.id);
        return <li key={piece.id}>
          <Link to={'?' + target} state={{ previousHero: { name: heroName, steps: 1, visit: location.key } }}
            className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 font-semibold text-gold-500 hover:underline focus-visible:outline-gold-500"
            aria-label={'Xem lịch sử ' + piece.name + (red ? ' bên Đỏ' : ' bên Đen')}>
            {label}<ArrowUpRight size={13} aria-hidden />
          </Link>
        </li>;
      })}
    </ul>
    {!side.pieces.length && <p className="text-sm text-ink-muted">Chưa có dữ liệu đội hình</p>}
    {!!side.skills.length && <p className="mt-3 text-sm text-ink-muted"><strong>Kỹ năng</strong> · {side.skills.join(' · ')}</p>}
  </div>;
}

export function HeroHistory({ hero, period, overview }: { hero: string; period: AnalyticsPeriod; overview: boolean }) {
  const [params, setParams] = useSearchParams();
  const { permissions } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const previous = location.state?.previousHero as { name: string; steps: number; visit: string } | undefined;
  // Keep the original history entry reachable even after filtering or paging on the new hero.
  function pushList(query: URLSearchParams) {
    setParams(query, { state: previous ? { previousHero: { ...previous, steps: previous.steps + 1 } } : null });
  }
  const match = params.get('match');
  function openMatch(id: string) {
    const next = new URLSearchParams(params);
    next.set('match', id);
    setParams(next, { state: { fromHeroList: true, previousHero: previous } });
  }
  function closeMatch() {
    if (location.state?.fromHeroList) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(params);
    next.delete('match');
    setParams(next, { replace: true });
  }
  const requested = Number(params.get('matchPage'));
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const outcome = params.get('outcome') ?? '';
  const player = params.get('player') ?? '';
  const excludeMirrors = params.get('excludeMirrors') === 'true';
  const resource = useResource<History>(signal => api.get('/admin/analytics/balance/heroes/' +
    encodeURIComponent(hero) + '/matches' + buildQuery({
      page, outcome, player, excludeMirrors: excludeMirrors || undefined, ...periodQuery(period)
    }), signal), [hero, period, page, outcome, player, excludeMirrors]);
  const data = resource.data;
  useBalanceScroll(!resource.loading, previous?.visit);
  const filters = ['outcome', 'player', 'excludeMirrors'];

  function apply(values?: FormData) {
    const query = new URLSearchParams(params);
    query.delete('matchPage');
    query.delete('match');
    for (const key of filters) {
      const value = String(values?.get(key) ?? '').trim();
      if (value) query.set(key, value);
      else query.delete(key);
    }
    pushList(query);
  }
  function change(next: number, range = period) {
    const query = new URLSearchParams(params);
    if (range !== period) query.delete('page');
    query.delete('match');
    query.set('period', range);
    query.set('matchPage', String(next));
    pushList(query);
  }
  return <div className="mx-auto max-w-7xl space-y-5">
    <nav aria-label="Điều hướng lịch sử trận" className="flex flex-wrap items-center gap-3 text-sm font-semibold text-gold-500">
      {previous && <Button icon={<ArrowLeft size={15} />} onClick={() => navigate(-previous.steps)}>
        Quay lại {previous.name}
      </Button>}
      {hasPermission(permissions, PERMISSION_READ) && <Link className="inline-flex items-center gap-1 hover:underline"
        to={balanceLink(params, 'overview')}>{overview && <ArrowLeft size={16} />}Về tổng quan</Link>}
      <Link className="inline-flex items-center gap-1 hover:underline" to={balanceLink(params, 'heroes')}>
        {!overview && <ArrowLeft size={16} />}Về bảng tướng
      </Link>
      {data && <span aria-current="page" className="inline-flex items-center gap-2 text-ink-muted"><ArrowRight size={14} />{data.heroName}</span>}
    </nav>
    <StatisticsHeading icon={Swords} title={data ? 'Trận đấu của ' + data.heroName : 'Trận đấu theo tướng'}
      description="Trận xếp hạng đã kết thúc, lọc theo ngày tạo trận. Trận cả hai bên cùng chọn được tính một lần.">
      <AnalyticsPeriodSelect value={period} onChange={value => change(1, value)} />
      <Button icon={<RefreshCw size={15} />} onClick={resource.reload}>Làm mới</Button>
    </StatisticsHeading>
    <StatisticsCard>
      <form key={params.toString()} className="flex flex-wrap items-end gap-3 text-sm"
        onSubmit={event => { event.preventDefault(); apply(new FormData(event.currentTarget)); }}>
        <label className="grid w-full gap-1.5 font-semibold sm:w-44">Kết quả
          <select name="outcome" defaultValue={outcome} className="input font-normal">
            <option value="">Tất cả kết quả</option>
            <option value="win">Thắng</option>
            <option value="loss">Thua</option>
            <option value="draw">Hòa</option>
          </select>
        </label>
        <label className="grid min-w-0 flex-1 basis-56 gap-1.5 font-semibold">Người dùng tướng
          <input type="search" className="input min-w-0 font-normal" name="player" defaultValue={player}
            placeholder="Tên hoặc mã người chơi" maxLength={100} />
        </label>
        <label className="flex cursor-pointer items-center gap-2 py-2">
          <input type="checkbox" name="excludeMirrors" value="true" defaultChecked={excludeMirrors}
            className="size-4 shrink-0 accent-gold-500" />
          Bỏ trận cả hai bên cùng chọn tướng này
        </label>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" icon={<Search size={15} />}>Lọc</Button>
          <Button variant="ghost" onClick={() => apply()}>Xóa bộ lọc</Button>
        </div>
      </form>
      <p className="mt-3 text-xs text-ink-muted">Kết quả tính theo bên chọn tướng. Khi lọc theo người chơi, chỉ tính kết quả của người đó.</p>
    </StatisticsCard>
    {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> :
      resource.loading || !data ? <Skeleton className="h-64 w-full" /> :
      <>
      <HistorySummary data={data} onFilter={pushList} />
      {!data.total ? <StatisticsCard title="Chưa có trận phù hợp">Hãy thử đổi bộ lọc hoặc chọn khoảng thời gian dài hơn.</StatisticsCard> : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>Trận mới nhất trước</strong>
          <Pager page={data.page} pages={Math.ceil(data.total / data.pageSize)} go={change} />
        </div>
        {data.items.map(game => <StatisticsCard key={game.id} title={matchLabel('result', game.result)}
          description={'Kết thúc lúc ' + formatDateTime(game.endedAt)}
          actions={<Button icon={<ArrowRight size={15} />} onClick={() => openMatch(game.id)}>Chi tiết trận</Button>}>
          <div className="grid gap-3 md:grid-cols-2">
            {game.sides.map(side => <Lineup key={side.side} side={side} hero={hero} heroName={data.heroName} />)}
          </div>
        </StatisticsCard>)}
        <Pager page={data.page} pages={Math.ceil(data.total / data.pageSize)} go={change} />
      </>}
      </>}
    {match && data?.items.some(game => game.id === match) &&
      <MatchDetailDrawer key={match} matchId={match} onClose={closeMatch} />}
  </div>;
}
