import { useEffect, useState } from 'react';
import { sampleLabel } from '../../lib/trends';
import { dateSpan } from '../../lib/trends';
import { HeroTrendChart, type HeroTrendDay, type MatchTrendDay } from './HeroTrendChart';
import { balanceParams, balanceLink, useBalanceScroll } from '../../lib/balanceNavigation';
import { useAuth } from '../../auth/AuthContext';
import { hasPermission, PERMISSION_HERO, PERMISSION_READ } from '../../lib/permissions';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Search, Swords, Trophy, ShieldX, Equal, Percent } from 'lucide-react';
import { api, buildQuery } from '../../lib/api';
import { loadHeroCatalog } from '../../lib/adminHeroCatalog';
import type { AdminHeroDto } from '../../lib/types';
import { useResource } from '../../lib/useResource';
import { periodQuery, type AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { formatDateTime, formatNumber, formatPercent } from '../../lib/format';
import { matchLabel } from '../../lib/matchLabels';
import { AnalyticsPeriodSelect } from '../AnalyticsPeriodSelect';
import { Button } from '../ui/Button';
import { ErrorState } from '../ui/ErrorState';
import { Segmented } from '../ui/Segmented';
import { Skeleton } from '../ui/Skeleton';
import { MatchDetailDrawer } from '../matches/MatchDetailDrawer';
import { Metric, Pager, StatisticsCard, StatisticsHeading } from './StatisticsUI';

type Side = {
  side: string; playerId: string | null; displayName: string | null; uid: string | null;
  pieces: { id: string; name: string; count: number; canViewHistory: boolean }[];
  factions?: { code: string; name: string }[];
  skills: string[];
  skillDetails?: { id: string; name: string; canViewHistory: boolean }[];
  matchesSubject: boolean;
};
type History = {
  trend?: HeroTrendDay[];
  playerTrend?: MatchTrendDay[];
  rankedTrend?: MatchTrendDay[];
  botTrend?: MatchTrendDay[];
  subjectName?: string; heroName: string | null; playerName: string | null; playerUid: string | null; total: number; wins: number; losses: number; draws: number; page: number; pageSize: number;
  items: { id: string; firstSide: string | null; mode: string; createdAt?: string; difficulty?: string | null; endedAt: string | null; result: string | null; sides: Side[] }[];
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
  const segments = [
    { count: wins, label: 'Thắng', color: 'bg-chart-3' },
    { count: draws, label: 'Hòa', color: 'bg-chart-draw' },
    { count: losses, label: 'Thua', color: 'bg-chart-loss' }
  ];
  return <section aria-label="Thống kê theo bộ lọc" aria-live="polite" className="space-y-2">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {cards.map(({ key, label, icon, count }) => (
        <div key={key} className="relative min-w-0">
          <Metric icon={icon} label={label} value={formatNumber(count)} />
          <button type="button" aria-pressed={selected === key}
            aria-label={label + ' · ' + formatNumber(count)}
            title={key ? 'Chỉ xem trận ' + label.toLowerCase() : 'Bỏ lọc kết quả'}
            onClick={() => selectOutcome(key)}
            className="absolute inset-0 cursor-pointer rounded-card transition-colors hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-500 aria-pressed:bg-gold-500/10 aria-pressed:ring-2 aria-pressed:ring-gold-500" />
        </div>
      ))}
      <div className="col-span-2 lg:col-span-1">
        <Metric icon={Percent} label="Tỷ lệ thắng" value={formatPercent(decided ? wins * 100 / decided : null)} hint={sampleLabel(decided) + ' · ' + formatNumber(decided) + ' trận có kết quả'} />
      </div>
    </div>
    {decided > 0 && <figure aria-label="Phân bố kết quả" className="card p-4">
      <div className="flex h-4 overflow-hidden rounded-md bg-surface-2" aria-hidden>
        {segments.map(({ count, label, color }) => <span key={label} className={color}
          title={label + ' · ' + formatNumber(count) + ' trận'} style={{ width: count * 100 / decided + '%' }} />)}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums text-ink-muted">
        {segments.map(({ count, label, color }) => <span key={label} className="inline-flex items-center gap-1.5">
          <i className={'size-2.5 rounded-sm ' + color} aria-hidden />{label} {formatPercent(count * 100 / decided)}
        </span>)}
      </figcaption>
    </figure>}
    {total > decided && <p className="text-sm text-ink-muted">
      Có {formatNumber(total - decided)} trận không xác định được kết quả riêng cho một bên. Những trận này chỉ tính vào tổng số trận.
      {' '}Tỷ lệ thắng tính trên {formatNumber(decided)} trận còn lại, kể cả trận hòa.
    </p>}
  </section>;
}

function Lineup({ side, hero, sourceName, first, badge, catalog }: { catalog: Map<string, AdminHeroDto> | null; badge?: string; first: boolean; side: Side; hero: string | null; sourceName: string }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const base = balanceParams(params, location.pathname === '/' ? 'overview' : 'heroes');
  const skills = side.skillDetails ?? side.skills.map(name => ({ id: '', name, canViewHistory: false }));
  const origin = { previousHistory: { name: sourceName, steps: 1, visit: location.key } };
  const selected = !!side.playerId && side.playerId === params.get('account');
  const playerTarget = new URLSearchParams(base);
  if (side.playerId) playerTarget.set('account', side.playerId);
  const red = side.side === 'red';
  const sideName = red ? 'Bên Đỏ' : 'Bên Đen';
  const picked = side.pieces.some(p => p.id === hero);
  const soldiers = side.pieces.filter(p => catalog?.get(p.id)?.classCode === 'SOLDIER');
  const heroes = side.pieces.filter(p => !soldiers.includes(p));
  // A hero that belongs to several factions is listed under each one.
  const groups = (side.factions ?? [])
    .map(faction => ({ ...faction, pieces: heroes.filter(p => catalog?.get(p.id)?.factionCodes.includes(faction.code)) }))
    .filter(group => group.pieces.length)
    .sort((a, b) => b.pieces.length - a.pieces.length);
  const others = heroes.filter(p => !groups.some(group => group.pieces.includes(p)));

  // Plain text that links to its own history; only the item being filtered is highlighted.
  function entry(label: string, current: boolean, target: string | null, about: string) {
    if (current) return <span aria-current="page" className="rounded bg-gold-500 px-1.5 py-0.5 font-bold text-on-accent">{label}</span>;
    if (!target) return label;
    return <Link to={target} state={origin} aria-label={'Xem lịch sử ' + about + ' ' + sideName.toLowerCase()}
      className="rounded-sm underline-offset-4 hover:text-gold-500 hover:underline focus-visible:outline-gold-500">{label}</Link>;
  }
  function amount(pieces: Side['pieces']) {
    return <span>{formatNumber(pieces.reduce((sum, piece) => sum + piece.count, 0))}</span>;
  }
  function pieceList(pieces: Side['pieces'], counted = true) {
    return <ul className="flex flex-wrap gap-x-4 gap-y-1">{pieces.map(piece => {
      const target = new URLSearchParams(base);
      target.set('hero', piece.id);
      const label = piece.name + (counted && piece.count > 1 ? ' × ' + formatNumber(piece.count) : '');
      return <li key={piece.id}>{entry(label, piece.id === hero, piece.canViewHistory ? '?' + target : null, piece.name)}</li>;
    })}</ul>;
  }
  function teamTarget(key: 'faction' | 'skill', value: string) {
    const target = balanceParams(params, 'teams');
    target.set(key, value);
    return '/statistics?' + target;
  }
  return <div className="min-w-0 rounded-card border border-border p-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <span className={'text-xs font-bold uppercase tracking-wide ' + (red ? 'text-red-700 dark:text-red-400' : 'text-ink-muted')}>{sideName}</span>
        {side.playerId && !selected ? <Link to={'?' + playerTarget} state={origin}
          className="block break-words text-base font-bold text-gold-500 hover:underline focus-visible:outline-gold-500"
          aria-label={'Xem lịch sử trận của ' + (side.displayName || side.uid)}>
          {side.displayName || side.uid || 'Người chơi'} <ArrowUpRight size={15} className="inline" aria-hidden />
        </Link> : <p className="break-words text-base font-bold">{side.displayName || 'Chưa rõ người chơi'}</p>}
        {side.uid && <p className="break-all font-mono text-xs text-ink-muted">Mã {side.uid}</p>}
      </div>
      {(picked || selected || first || badge) && <span className="rounded-md bg-surface-2 px-2 py-1 text-xs font-bold text-gold-500">{badge ? badge : first ? 'Đi trước' : selected ? 'Đang xem' : 'Có chọn tướng'}</span>}
    </div>
    <dl className="mt-3 text-sm [&>div]:grid [&>div]:gap-x-6 [&>div]:gap-y-1 [&>div]:border-t [&>div]:border-border [&>div]:py-2 sm:[&>div]:grid-cols-[7rem_minmax(0,1fr)] [&_dt]:flex [&_dt]:justify-between [&_dt]:gap-2 [&_dt]:tabular-nums [&_dt]:text-ink-muted">
      {groups.map(group => {
        const label = group.name || matchLabel('faction', group.code);
        return <div key={group.code}>
          <dt><span className="font-bold text-gold-500">{entry(label, params.get('faction') === group.code, teamTarget('faction', group.code), 'phe ' + label)}</span>{amount(group.pieces)}</dt>
          <dd>{pieceList(group.pieces)}</dd>
        </div>;
      })}
      {!!others.length && <div><dt>{groups.length ? 'Khác' : 'Đội hình'}{amount(others)}</dt><dd>{pieceList(others)}</dd></div>}
      {!!soldiers.length && <div><dt>Quân Tốt{amount(soldiers)}</dt><dd className="text-ink-muted">{pieceList(soldiers, soldiers.length > 1)}</dd></div>}
      {!side.pieces.length && <div><dt>Đội hình</dt><dd className="text-ink-muted">Chưa có dữ liệu</dd></div>}
      {!!skills.length && <div><dt>Kỹ năng<span>{formatNumber(skills.length)}</span></dt><dd><ul className="flex flex-wrap gap-x-4 gap-y-1">
        {skills.map((skill, index) => <li key={skill.id || index}>
          {entry(skill.name, !!skill.id && skill.id === params.get('skill'), skill.canViewHistory ? teamTarget('skill', skill.id) : null, 'kỹ năng ' + skill.name)}
        </li>)}
      </ul></dd></div>}
    </dl>
  </div>;
}

export function HeroHistory({ bot, subject, personal, ranked, period, overview, team }: { bot: boolean; team?: 'skill' | 'faction'; ranked: boolean; subject: string; personal: boolean; period: AnalyticsPeriod; overview: boolean }) {
  const [params, setParams] = useSearchParams();
  const { permissions } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const previous = location.state?.previousHistory as { name: string; steps: number; visit: string } | undefined;
  // Keep the original history entry reachable even after filtering or paging in the new history.
  function pushList(query: URLSearchParams) {
    setParams(query, { state: previous ? { previousHistory: { ...previous, steps: previous.steps + 1 } } : null });
  }
  const match = params.get('match');
  function openMatch(id: string) {
    const next = new URLSearchParams(params);
    next.set('match', id);
    setParams(next, { state: { fromHeroList: true, previousHistory: previous } });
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
  const firstMove = ranked && subject === 'first';
  const outcome = ranked && !firstMove ? '' : params.get('outcome') ?? '';
  const player = personal || ranked ? '' : params.get('player') ?? '';
  const mode = personal ? params.get('mode') ?? '' : '';
  const difficulty = bot ? params.get('difficulty') ?? '' : '';
  const excludeMirrors = !bot && !ranked && !personal && params.get('excludeMirrors') === 'true';
  const equipped = team === 'skill' && params.get('usage') === 'equipped';
  const badge = team === 'faction' ? 'Có tướng thuộc phe' : equipped ? 'Đã trang bị' : 'Đã kích hoạt';
  const path = bot ? 'bot' : team ? 'teams' : ranked ? 'ranked' : (personal ? 'players/' : 'heroes/') + encodeURIComponent(subject);
  const since = params.get('since');
  const until = params.get('until');
  const focused = since && until && Date.parse(since) <= Date.parse(until) ? { from: since, to: until } : null;
  // API lịch sử không trả phe và loại quân của từng tướng nên lấy từ danh mục tướng; thiếu quyền hoặc tải lỗi thì đội hình hiện một hàng.
  const canReadHeroes = hasPermission(permissions, PERMISSION_HERO);
  const { data: catalog } = useResource(async signal => canReadHeroes
    ? new Map((await loadHeroCatalog(signal)).map(h => [h.id, h])) : null, [canReadHeroes]);
  const resource = useResource(async signal => {
    const range = focused ?? periodQuery(period);
    const result = await api.get<History>('/admin/analytics/balance/' + path + '/matches' + buildQuery({
      faction: team === 'faction' ? subject : undefined, skillId: team === 'skill' ? subject : undefined,
      equipped: equipped || undefined, firstMove: firstMove || undefined,
      page, outcome, player, mode, difficulty, excludeMirrors: excludeMirrors || undefined, ...range
    }), signal);
    return { ...result, range };
  }, [since, until, path, team, subject, equipped, firstMove, period, page, outcome, player, mode, difficulty, excludeMirrors]);
  const data = resource.data;
  useBalanceScroll(!resource.loading, previous?.visit);
  const title = bot ? 'Lịch sử đấu với máy' : team === 'faction' ? 'Phe ' + matchLabel('faction', subject) :
    team === 'skill' ? data?.subjectName || 'Kỹ năng' : ranked ? (firstMove ? 'Kết quả của bên đi trước' : 'Trận xếp hạng') : personal ? data?.playerName || data?.playerUid || 'Người chơi' : data?.heroName || 'Tướng';

  // Lọc ngay khi chọn. Gõ tên thì thay URL tại chỗ để nút quay lại không phải lùi từng chữ.
  function filter(key: string, value: string, typing = false) {
    const query = new URLSearchParams(params);
    query.delete('matchPage');
    query.delete('match');
    if (value) query.set(key, value);
    else query.delete(key);
    if (typing) setParams(query, { replace: true, state: location.state });
    else pushList(query);
  }
  const [search, setSearch] = useState(player);
  useEffect(() => setSearch(current => current.trim() === player ? current : player), [player]);
  useEffect(() => {
    if (search.trim() === player) return;
    const timer = setTimeout(() => filter('player', search.trim(), true), 300);
    return () => clearTimeout(timer);
  }, [search, player, params]);

  function change(next: number, range = period) {
    const query = new URLSearchParams(params);
    if (range !== period) {
      query.delete('page');
      query.delete('trendUnit');
      query.delete('since');
      query.delete('until');
    }
    query.delete('match');
    query.set('period', range);
    query.set('matchPage', String(next));
    pushList(query);
  }
  return <div className="space-y-5">
    <nav aria-label="Điều hướng lịch sử trận" className="flex flex-wrap items-center gap-3 text-sm font-semibold text-gold-500">
      {previous && <Button icon={<ArrowLeft size={15} />} onClick={() => navigate(-previous.steps)}>
        Quay lại {previous.name}
      </Button>}
      {bot && !previous && <Link className="inline-flex items-center gap-1 hover:underline" to={balanceLink(params, 'bot')}>
        <ArrowLeft size={16} />Về độ khó của máy
      </Link>}
      {team && !previous && <Link className="inline-flex items-center gap-1 hover:underline" to={balanceLink(params, 'teams')}>
        <ArrowLeft size={16} />Về Phe và kỹ năng
      </Link>}
      {hasPermission(permissions, PERMISSION_READ) && <Link className="inline-flex items-center gap-1 hover:underline"
        to={balanceLink(params, 'overview')}>{overview && <ArrowLeft size={16} />}Về tổng quan</Link>}
      <Link className="inline-flex items-center gap-1 hover:underline" to={balanceLink(params, 'heroes')}>
        {!overview && <ArrowLeft size={16} />}Về bảng tướng
      </Link>
      {data && <span aria-current="page" className="inline-flex items-center gap-2 text-ink-muted"><ArrowRight size={14} />{title}</span>}
    </nav>
    <StatisticsHeading icon={Swords} title={team || ranked || bot ? title : data ? 'Trận đấu của ' + title : personal ? 'Lịch sử người chơi' : 'Trận đấu theo tướng'}
      description={bot ? 'Trận đấu với máy được tính theo ngày kết thúc.' : team ? 'Mỗi trận xếp hạng đã kết thúc chỉ tính một lần, kể cả khi hai bên cùng dùng phe hoặc kỹ năng đang xem.' : firstMove ? 'Chỉ tính trận xếp hạng có hai người chơi và xác định được bên đi trước. Chọn thẻ kết quả để lọc theo bên đó.' :
        ranked ? 'Trận xếp hạng được lọc theo ngày kết thúc.' : personal ? (data?.playerUid ? 'Mã ' + data.playerUid + ' · ' : '') + 'Thống kê theo ngày kết thúc trận.' :
        'Lọc trận xếp hạng theo ngày kết thúc. Trận cả hai bên cùng chọn được tính một lần.'}>
      <AnalyticsPeriodSelect value={period} onChange={value => change(1, value)} />
    </StatisticsHeading>
    {focused && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 p-3 text-sm">
      <strong>Ngày tạo trận · {dateSpan(focused.from, focused.to)} (giờ Việt Nam)</strong>
      <Button variant="ghost" onClick={() => {
        const q = new URLSearchParams(params);
        for (const key of ['since', 'until', 'matchPage', 'match']) q.delete(key);
        pushList(q);
      }}>Xem cả kỳ</Button>
    </div>}
    {!ranked && <StatisticsCard className="[&>.list-head]:mb-0" filters={<>
      {!personal && <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" aria-hidden />
        <input type="search" className="input pl-8" aria-label={bot || team ? 'Tìm người chơi' : 'Tìm người chơi chọn tướng này'}
          placeholder="Tên hoặc mã người chơi" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} />
      </div>}
      <select className="input" aria-label="Kết quả" value={outcome} onChange={event => filter('outcome', event.target.value)}>
        <option value="">Kết quả</option>
        {['win', 'loss', 'draw'].map(key => <option key={key} value={key}>{matchLabel('outcome', key)}</option>)}
      </select>
      {personal && <select className="input" aria-label="Chế độ" value={mode} onChange={event => filter('mode', event.target.value)}>
        <option value="">Chế độ</option>
        {['ranked', 'bot', 'custom'].map(key => <option key={key} value={key}>{matchLabel('mode', key)}</option>)}
      </select>}
      {bot && <select className="input" aria-label="Độ khó" value={difficulty} onChange={event => filter('difficulty', event.target.value)}>
        <option value="">Độ khó</option>
        {['easy', 'medium', 'hard'].map(key => <option key={key} value={key}>{matchLabel('difficulty', key)}</option>)}
        <option value="unknown">Chưa xác định</option>
      </select>}
      {!personal && !bot && <label className="flex max-w-none! cursor-pointer items-center gap-2 py-2 text-sm">
        <input type="checkbox" checked={excludeMirrors} onChange={event => filter('excludeMirrors', event.target.checked ? 'true' : '')}
          className="size-4 shrink-0 accent-gold-500" />
        {team === 'faction' ? 'Bỏ qua trận cả hai bên cùng có tướng thuộc phe này' : team === 'skill' ?
          (equipped ? 'Bỏ qua trận cả hai bên cùng trang bị kỹ năng này' : 'Bỏ qua trận cả hai bên cùng kích hoạt kỹ năng này') : 'Bỏ qua trận cả hai bên cùng chọn tướng này'}
      </label>}
    </>} actions={team === 'skill' && <Segmented label="Cách sử dụng kỹ năng" value={equipped ? 'equipped' : ''}
      options={[['', 'Đã kích hoạt'], ['equipped', 'Đã trang bị']]} onChange={value => filter('usage', value)} />}>
      {null}
    </StatisticsCard>}
    {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> :
      resource.loading || !data ? <Skeleton className="h-64 w-full" /> :
      <>
      {ranked && !firstMove && data.rankedTrend && <p className="text-sm text-ink-muted">
        Trong {formatNumber(data.total)} trận xếp hạng, {formatNumber(data.rankedTrend.reduce((n, d) => n + d.decided, 0))} trận xác định được bên đi trước và kết quả để tính tỷ lệ thắng.
      </p>}
      {(!ranked || firstMove) && <HistorySummary data={data} onFilter={pushList} />}
      {bot && data.botTrend &&
        <HeroTrendChart key={JSON.stringify([period, difficulty, player, outcome])} rows={data.botTrend} period={period} range={data.range} usage="bot" />}
      {ranked && data.rankedTrend &&
        <HeroTrendChart key={subject + period + outcome} rows={data.rankedTrend} period={period} range={data.range} usage="ranked" />}
      {personal && data.playerTrend &&
        <HeroTrendChart key={subject + period + mode + outcome} rows={data.playerTrend} period={period} range={data.range} usage="player" />}
      {!personal && !ranked && data.trend &&
        <HeroTrendChart rows={data.trend} period={period} range={data.range}
          usage={team === 'skill' ? (equipped ? 'equipped' : 'activated') : team} />}
      {!data.total ? <StatisticsCard title="Chưa có trận phù hợp">Hãy thử đổi bộ lọc hoặc chọn khoảng thời gian dài hơn.</StatisticsCard> : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>{ranked && !firstMove && formatNumber(data.total) + ' trận · '}Xếp theo thời gian kết thúc, mới nhất trước</strong>
          <Pager page={data.page} pages={Math.ceil(data.total / data.pageSize)} go={change} />
        </div>
        {data.items.map(game => <StatisticsCard key={game.id} title={matchLabel('result', game.result)}
          description={[
            personal && matchLabel('mode', game.mode),
            game.mode === 'bot' && 'Độ khó: ' + matchLabel('difficulty', game.difficulty || 'unknown'),
            ranked && !game.firstSide && 'Chưa xác định bên đi trước',
            game.createdAt && 'Tạo lúc ' + formatDateTime(game.createdAt),
            'Kết thúc lúc ' + formatDateTime(game.endedAt)
          ].filter(Boolean).join(' · ')}
          actions={<Button icon={<ArrowRight size={15} />} onClick={() => openMatch(game.id)}>Chi tiết trận</Button>}>
          <div className="grid gap-3 md:grid-cols-2">
            {game.sides.map(side => <Lineup key={side.side} side={side} catalog={catalog} first={ranked && game.firstSide === side.side} badge={team && side.matchesSubject ? badge : undefined} hero={personal || ranked || bot || team ? null : subject} sourceName={title} />)}
          </div>
        </StatisticsCard>)}
        <Pager page={data.page} pages={Math.ceil(data.total / data.pageSize)} go={change} />
      </>}
      </>}
    {match && data?.items.some(game => game.id === match) &&
      <MatchDetailDrawer key={match} matchId={match} onClose={closeMatch} />}
  </div>;
}
