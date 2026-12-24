import { StatisticsTable } from '../components/analytics/StatisticsTable';
import { comparisonMinimum, sampleLabel } from '../lib/trends';
import { HeroComparison, TeamComparison, PlayerComparison, type ComparisonPlayer } from '../components/analytics/HeroComparison';
import { BotDifficultyTrend } from '../components/analytics/BotDifficultyTrend';
import { HeroScatter, HeroBars, Magnitude, comparisonRule, missingForComparison, qualifies, rate, ratio } from '../components/analytics/BalanceCharts';
import { balanceLink, balanceParams, useBalanceScroll } from '../lib/balanceNavigation';
import { HeroHistory } from '../components/analytics/HeroHistory';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bot, ChartColumn, RefreshCw, Scale, Swords, Users, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, PERMISSION_ANALYTICS, PERMISSION_READ } from '../lib/permissions';
import { AnalyticsPeriodSelect } from '../components/AnalyticsPeriodSelect';
import { Metric, StatisticsCard as Card, StatisticsHeading } from '../components/analytics/StatisticsUI';
import { OutcomeBars } from '../components/analytics/OutcomeBars';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { periodQuery, playerBatch, type AnalyticsPeriod } from '../lib/analyticsPeriod';
import { api, buildQuery } from '../lib/api';
import { classLabel } from '../lib/classLabel';
import { formatNumber as num, formatPercent as pct } from '../lib/format';
import { matchLabel } from '../lib/matchLabels';
import type { AdminBalanceAnalyticsDto, AdminBotAnalyticsDto, AdminHeroWinRateDto } from '../lib/types';
import { useResource } from '../lib/useResource';

const pageInfo = {
  overview: ['Cân bằng trò chơi', 'Xem lợi thế đi trước và tìm những tướng cần kiểm tra thêm trong các trận xếp hạng.'],
  heroes: ['Thống kê tướng', 'So sánh tỷ lệ thắng và tỷ lệ chọn trong các trận xếp hạng. Bấm tên tướng trong bảng để xem lịch sử đấu.'],
  teams: ['Thống kê phe và kỹ năng', 'So sánh các phe hoặc kỹ năng trong trận xếp hạng. Chọn một mục trong phần kết quả để xem các trận liên quan.'],
  bot: ['Thống kê đấu với máy', 'So sánh tỷ lệ thắng của người chơi ở từng độ khó. Bấm vào một độ khó để xem lịch sử đấu.'],
  players: ['Thống kê người chơi', 'So sánh tỷ lệ thắng và số trận của từng người chơi theo thời gian, chế độ và kết quả.']
} as const;

const tabs = [
  ['heroes', 'Tướng', Swords], ['teams', 'Phe và kỹ năng', Users], ['bot', 'Độ khó của máy', Bot], ['players', 'Người chơi', UserRound]
] as const;
const link = 'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-gold-500 hover:bg-surface-2';

export function BalancePage({ overview = false }: { overview?: boolean }) {
  const [params, setParams] = useSearchParams();
  const { permissions } = useAuth();
  const value = params.get('period');
  const period: AnalyticsPeriod = value === '7' || value === '90' || value === 'all' ? value : '30';
  const section = overview ? 'overview' : tabs.find(([key]) => key === params.get('section'))?.[0] ?? 'heroes';
  const [pageTitle, pageDescription] = pageInfo[section];
  const vsBot = section === 'bot';
  const allowed = hasPermission(permissions, PERMISSION_ANALYTICS);
  const account = params.get('account');
  const report = params.get('report');
  const bot = vsBot && report === 'bot' && !account && !params.has('hero');
  const ranked = report === 'ranked' || report === 'first';
  const team = !account && !params.get('hero') && !ranked && section === 'teams'
    ? params.get('faction') ? 'faction' : params.get('skill') ? 'skill' : undefined : undefined;
  const subject = account || params.get('hero') || (ranked || bot ? report : team ? params.get(team) : null);
  const compareHeroes = section === 'heroes';
  const compareTeams = section === 'teams';
  const comparePlayers = section === 'players';
  const { offset, limit, player } = playerBatch(params);
  const mode = comparePlayers ? params.get('mode') ?? '' : '';
  const outcome = comparePlayers ? params.get('outcome') ?? '' : '';
  const resource = useResource<((AdminBalanceAnalyticsDto | AdminBotAnalyticsDto | { players: ComparisonPlayer[] }) & { range: ReturnType<typeof periodQuery> }) | null>(async signal => {
    if (!allowed || subject) return null;
    const range = periodQuery(period);
    if (comparePlayers) {
      const players = await api.get<ComparisonPlayer[]>('/admin/analytics/balance/players/comparison' +
        buildQuery({ ...range, mode, outcome, player, offset, limit }), signal);
      return { players, range };
    }
    if (vsBot) {
      const report = await api.get<AdminBotAnalyticsDto>('/admin/analytics/bot' + buildQuery(range), signal);
      return { ...report, range };
    }
    const report = await api.get<AdminBalanceAnalyticsDto>('/admin/analytics/balance' + buildQuery({
      ...range, mode: 'ranked', includeHeroTrend: compareHeroes || undefined, includeTeamTrend: compareTeams || undefined
    }), signal);
    return { ...report, range };
  }, [period, vsBot, compareHeroes, compareTeams, comparePlayers, mode, outcome, player, offset, limit, allowed, subject]);
  const data = resource.data;
  useBalanceScroll(!subject && !resource.loading && !!data);
  if (!allowed) return <Card title="Tổng quan">Bạn cần quyền Thống kê để xem báo cáo này.</Card>;
  if (subject) return <HeroHistory bot={bot} team={team} key={(team ?? (account ? 'player-' : 'hero-')) + subject} subject={subject} personal={!!account} ranked={ranked && !account && !params.has('hero')} period={period} overview={overview} />;
  const botHistory = balanceLink(params, 'bot') + '&report=bot';
  const botRows = data && 'botMatches' in data ? data.byDifficulty.map(row => ({
    ...row, key: row.difficulty, historySource: 'Độ khó của máy',
    href: botHistory + '&difficulty=' + encodeURIComponent(row.difficulty),
    label: row.difficulty === 'unknown' ? 'Chưa xác định' : matchLabel('difficulty', row.difficulty),
    wins: row.losses, losses: row.wins, winRate: ratio(row.losses, row.matches)
  })) : [];
  return <div className="mx-auto max-w-7xl space-y-5">
    <StatisticsHeading icon={tabs.find(([key]) => key === section)?.[2] ?? Scale} title={pageTitle}
      description={pageDescription + ' Thống kê theo ngày kết thúc trận (giờ Việt Nam).'}>
      <AnalyticsPeriodSelect value={period} onChange={next => setParams(balanceParams(params, section, next))} />
      <Button icon={<RefreshCw size={15} />} onClick={resource.reload}>Làm mới</Button>
    </StatisticsHeading>
    <nav aria-label="Phân tích cân bằng" className="flex flex-wrap gap-1 rounded-xl border border-[#d1c5b3] bg-panel p-2">
      {hasPermission(permissions, PERMISSION_READ) && <Link to={balanceLink(params, 'overview')} aria-current={overview ? 'page' : undefined}
        className={overview ? active : link}><ChartColumn size={17} />Tổng quan</Link>}
      {tabs.map(([key, label, Icon]) => <Link key={key} to={balanceLink(params, key)}
        aria-current={section === key ? 'page' : undefined} className={section === key ? active : link}><Icon size={17} />{label}</Link>)}
    </nav>
    {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> :
      resource.loading || !data ? <Skeleton className="h-64 w-full" /> :
      'players' in data ? <PlayerComparison players={data.players} period={period} range={data.range} /> :
      'botMatches' in data ? <>
        <BotDifficultyTrend key={period} period={period} range={data.range} rows={data.difficultyTrend} />
        <Card title="Kết quả theo độ khó" description="Các cột kết quả tính từ phía người chơi.">
          <Link className={link + ' mb-4 border border-gold-500/40'} to={botHistory}
            state={{ previousHistory: { name: 'Độ khó của máy', steps: 1, visit: botHistory } }}>
            Lịch sử đấu với máy <ArrowRight size={16} />
          </Link>
          <OutcomeBars group="Độ khó" view="chart" rows={botRows} />
          <div className="mt-5"><OutcomeBars group="Độ khó" view="table" rows={botRows} /></div>
        </Card>
      </> : !data.matchCount ? <Card title="Chưa có trận xếp hạng trong kỳ">Hãy chọn khoảng thời gian dài hơn.</Card> :
      overview ? <Overview data={data} period={period} /> : section === 'teams' ? <Teams data={data} period={period} /> : <Heroes data={data} period={period} />}
  </div>;
}

const active = 'inline-flex items-center gap-2 rounded-lg bg-gold-500 px-3 py-2 text-sm font-semibold text-white';

const sorts = { high: 'Tỷ lệ thắng cao', low: 'Tỷ lệ thắng thấp', popular: 'Được chọn nhiều', rare: 'Được chọn ít' };
type Sort = keyof typeof sorts;
function ordered(heroes: AdminHeroWinRateDto[], sort: Sort) {
  const byRate = sort === 'high' || sort === 'low';
  return [...heroes].sort((a, b) => {
    if (!byRate) return (sort === 'popular' ? b.picks - a.picks : a.picks - b.picks);
    return Number(qualifies(b)) - Number(qualifies(a)) ||
      Number(!!b.exclusiveMatches) - Number(!!a.exclusiveMatches) ||
      (sort === 'high' ? 1 : -1) * ((rate(b) ?? 0) - (rate(a) ?? 0)) || b.exclusiveMatches - a.exclusiveMatches;
  });
}
function Overview({ data, period }: { data: AdminBalanceAnalyticsDto; period: string }) {
  const [params] = useSearchParams();
  const eligible = data.heroes.filter(qualifies);
  const first = data.firstMoveAdvantage;
  const metricLink = 'group relative rounded-2xl transition-shadow hover:ring-2 hover:ring-gold-500 focus-visible:outline-gold-500 [&>div]:h-full [&>div]:pr-9';
  const arrow = <ArrowRight size={17} aria-hidden className="absolute right-3 top-5 text-gold-500 transition-transform group-hover:translate-x-0.5" />;
  return <>
    <div className="grid gap-3 sm:grid-cols-3">
      <Link className={metricLink} to={balanceLink(params, 'overview') + '&report=ranked'}>
        <Metric icon={Swords} label="Trận xếp hạng" value={num(data.matchCount)} hint={num(data.playerMatchCount) + ' đội hình người chơi'} />
        {arrow}
      </Link>
      <Link className={metricLink} to={balanceLink(params, 'overview') + '&report=first'}>
        <Metric icon={Scale} label="Tỷ lệ thắng của bên đi trước" value={pct(first.value)} hint={num(first.sampleSize) + ' / ' + num(data.matchCount) + ' trận xác định được bên đi trước · ' + sampleLabel(first.sampleSize)} />
        {arrow}
      </Link>
      <Link className={metricLink} to={'/statistics?section=heroes&sample=eligible&period=' + period}>
        <Metric icon={Users} label="Tướng đủ dữ liệu để so sánh" value={num(eligible.length) + ' / ' + num(data.heroes.length)} hint={num(data.heroes.length - eligible.length) + ' tướng chưa đủ dữ liệu'} />
        {arrow}
      </Link>
    </div>
    <HeroScatter data={data} />
    <Card title="Tướng nổi bật theo tỷ lệ thắng và lượt chọn" description={comparisonRule + ' Hãy xem lại các trận đấu trước khi điều chỉnh sức mạnh tướng.'}>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(sorts) as Sort[]).map(sort => {
          const byRate = sort === 'high' || sort === 'low';
          const rows = ordered(byRate ? eligible : data.heroes, sort);
          const hero = rows[0];
          const tied = rows.filter(h => byRate ? rate(h) === rate(hero!) : h.picks === hero!.picks).length;
          return <div key={sort} className="relative rounded-xl border border-[#d1c5b3] p-4 transition-colors hover:bg-surface-2">
            <Link to={'/statistics?period=' + period + '&section=heroes&sort=' + sort}
            className="after:absolute after:inset-0">
            <div className="flex items-center justify-between gap-2 font-bold text-gold-500">{sorts[sort]} nhất <ArrowRight size={17} /></div></Link>
            {hero ? <>
              <div className="my-3 flex flex-wrap items-center justify-between gap-2 text-xl font-bold">
                <span><Link className="relative z-10 hover:text-gold-500 hover:underline" title="Xem các trận có tướng này"
                  to={balanceLink(params, 'overview') + '&hero=' + hero.heroId}>{hero.heroName}</Link>{tied > 1 && <small className="ml-2 text-xs text-ink-muted">và {num(tied - 1)} tướng đồng hạng</small>}</span>
                <span>{pct(byRate ? rate(hero) : ratio(hero.picks, data.playerMatchCount))}</span>
              </div>
              <p className="text-sm text-ink-muted">{byRate ? num(hero.exclusiveWins) + ' thắng / ' + num(hero.exclusiveMatches) + ' trận' :
                num(hero.picks) + ' / ' + num(data.playerMatchCount) + ' đội hình'} · {num(hero.playerCount)} người chọn</p>
            </> : <p className="mt-3 text-ink-muted">Chưa đủ dữ liệu để so sánh</p>}
          </div>;
        })}
      </div>
    </Card>
  </>;
}

function Heroes({ data, period }: { data: AdminBalanceAnalyticsDto & { range: ReturnType<typeof periodQuery> }; period: AnalyticsPeriod }) {
  const [params, setParams] = useSearchParams();
  const sort = (Object.keys(sorts) as Sort[]).find(key => key === params.get('sort')) ?? 'high';
  const group = params.get('class') ?? '';
  const classes = Array.from(new Set(data.heroes.map(h => h.classCode))).filter(Boolean);
  const sample = params.get('sample') ?? '';
  const byClass = data.heroes.filter(h => !group || h.classCode === group);
  const eligibleCount = byClass.filter(qualifies).length;
  const rows = ordered(byClass.filter(h => sample === 'eligible' ? qualifies(h) :
    sample === 'insufficient' ? !qualifies(h) : true), sort);
  const chart = params.get('view') === 'chart';
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (key === 'sort') next.delete('table.heroes.sort');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  return <Card title="Hiệu quả từng tướng">
    <dl className="mb-4 grid gap-3 rounded-xl bg-surface-2 p-4 text-sm sm:grid-cols-3">
      <div><dt className="font-bold">Tỷ lệ thắng</dt><dd className="mt-1 text-ink-muted">Số trận thắng chia cho số trận chỉ một bên chọn tướng này.</dd></div>
      <div><dt className="font-bold">Tỷ lệ chọn</dt><dd className="mt-1 text-ink-muted">Phần trăm đội hình có tướng này, kể cả khi cả hai bên cùng chọn.</dd></div>
      <div><dt className="font-bold">Điều kiện so sánh</dt><dd className="mt-1 text-ink-muted">{comparisonRule}</dd></div>
    </dl>
    <div className="mb-4 flex flex-wrap gap-3">
      <label className="grid w-full gap-1 text-sm font-semibold sm:w-auto">Điều kiện so sánh
        <select className="input font-normal" aria-label="Điều kiện so sánh" value={sample} onChange={e => update('sample', e.target.value)}>
          <option value="">Tất cả tướng đã được chọn ({num(byClass.length)})</option>
          <option value="eligible">Đủ dữ liệu · Từ {comparisonMinimum} trận ({num(eligibleCount)})</option>
          <option value="insufficient">Chưa đủ dữ liệu · Dưới {comparisonMinimum} trận ({num(byClass.length - eligibleCount)})</option>
        </select>
      </label>
      <label className="grid w-full gap-1 text-sm font-semibold sm:w-auto">Loại quân
        <select className="input font-normal" aria-label="Loại quân" value={group} onChange={e => update('class', e.target.value)}>
          <option value="">Tất cả loại quân</option>
          {classes.map(code => <option key={code} value={code}>{classLabel(code)}</option>)}
        </select>
      </label>
      <label className="grid w-full gap-1 text-sm font-semibold sm:w-auto">Ưu tiên so sánh
        <select className="input font-normal" aria-label="Ưu tiên so sánh" value={sort} onChange={e => update('sort', e.target.value)}>
          {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label} nhất</option>)}
        </select>
      </label>
    </div>
    {!!rows.length && <details className="mb-4">
      <summary className="cursor-pointer py-2 font-semibold text-gold-500">Xem tương quan giữa tỷ lệ chọn và tỷ lệ thắng</summary>
      <HeroScatter data={{ ...data, heroes: rows }} />
    </details>}
    {!!rows.length && !!data.heroTrend?.length && <HeroComparison heroes={rows} days={data.heroTrend} period={period} range={data.range} />}
    <div className="mb-4 inline-flex rounded-lg bg-surface-2 p-1" role="group" aria-label="Hiển thị thống kê tướng">
      {['Bảng số liệu', 'Biểu đồ'].map((label, index) => <button key={label} type="button"
        aria-pressed={chart === (index === 1)} className="rounded-md px-3 py-2 text-sm font-semibold aria-pressed:bg-panel aria-pressed:text-gold-500 aria-pressed:shadow-sm"
        onClick={() => {
          const query = new URLSearchParams(params);
          if (index === 1) query.set('view', 'chart');
          else query.delete('view');
          setParams(query);
        }}>{label}</button>)}
    </div>
    {!rows.length ? <p>Không có tướng khớp bộ lọc. Hãy đổi loại quân hoặc điều kiện so sánh.</p> :
      <StatisticsTable scope="heroes" title="Tướng" rows={rows}
        search={h => h.heroName + ' ' + h.heroCode + ' ' + classLabel(h.classCode)}
        minimum={['Lượt chọn tối thiểu', h => h.picks]}
        chart={chart ? page => <HeroBars rows={page} total={data.playerMatchCount} /> : undefined}
        columns={[
          ['Tướng', h => h.heroName], ['Người chọn', h => h.playerCount],
          ['Lượt chọn', h => h.picks], ['Tỷ lệ chọn', h => ratio(h.picks, data.playerMatchCount)],
          ['Trận chỉ một bên chọn', h => h.exclusiveMatches], ['Thắng', h => h.exclusiveWins],
          ['Hòa', h => h.exclusiveDraws], ['Thua', h => h.exclusiveMatches - h.exclusiveWins - h.exclusiveDraws],
          ['Tỷ lệ thắng', rate]
        ]}>
      {h => <tr key={h.heroId} className="relative hover:bg-surface-2 focus-within:bg-surface-2">
        <td className="whitespace-nowrap"><Link className="inline-flex items-center gap-1 font-bold text-gold-500 after:absolute after:inset-0"
          to={'?' + params + '&hero=' + h.heroId} aria-label={'Xem trận đấu của ' + h.heroName}>{h.heroName}<ArrowRight size={14} /></Link><div className="text-xs text-ink-muted">{classLabel(h.classCode)}</div></td>
        <td className="text-right">{num(h.playerCount)}</td><td className="text-right">{num(h.picks)}</td>
        <td className="text-right">{pct(ratio(h.picks, data.playerMatchCount))}</td>
        {[h.exclusiveMatches, h.exclusiveWins, h.exclusiveDraws, h.exclusiveMatches - h.exclusiveWins - h.exclusiveDraws].map((n, i) =>
          <td key={i} className="text-right tabular-nums">{num(n)}</td>)}
        <td className="text-right font-bold">{pct(rate(h))}<div className={'whitespace-normal text-xs font-normal ' + (qualifies(h) ? 'text-ink-muted' : 'text-gold-500')}>{missingForComparison(h) || sampleLabel(h.exclusiveMatches)}</div></td>
      </tr>}
      </StatisticsTable>}
  </Card>;
}

function Teams({ data, period }: { data: AdminBalanceAnalyticsDto & { range: ReturnType<typeof periodQuery> }; period: AnalyticsPeriod }) {
  const [params] = useSearchParams();
  const maximum = data.skills.reduce((max, s) => Math.max(max, s.uses, s.matches), 0);
  const history = (key: 'faction' | 'skill', id: string, equipped = false) => {
    const next = balanceParams(params, 'teams');
    next.set(key, id);
    if (equipped) next.set('usage', 'equipped');
    return '?' + next;
  };
  const factions = data.factions.map(f => ({ ...f, key: f.factionCode, href: history('faction', f.factionCode), label: matchLabel('faction', f.factionCode) }));
  const skills = data.skills.map(s => ({ ...s,
    activated: data.teamTrend?.reduce((sum, day) => sum + (day.activated[s.skillId]?.uses ?? 0), 0) ?? null
  }));
  function skillLink(id: string, equipped = false) {
    const to = history('skill', id, equipped);
    return { to, state: { previousHistory: { name: 'Phe và kỹ năng', steps: 1, visit: to } } };
  }
  return <>
    {!!data.teamTrend?.length && <Card title="So sánh theo thời gian"
      description="Tỷ lệ thắng tính trong số đội hình sử dụng phe hoặc kỹ năng đã chọn. Tỷ lệ sử dụng tính trên tất cả đội hình. Nếu hai bên cùng dùng, bảng tính hai đội hình và lịch sử ghi một trận.">
      <TeamComparison data={data} days={data.teamTrend} period={period} range={data.range} />
    </Card>}
    <Card title="Kết quả theo phe" description="Mỗi đội hình được tính một lần cho từng phe có mặt. Hai bên có thể cùng dùng một phe.">
      <OutcomeBars group="Phe" view="chart" rows={factions} />
      <div className="mt-5"><OutcomeBars group="Phe" view="table" rows={factions} /></div>
    </Card>
    <Card title="Kỹ năng đội hình" description="Một đội hình có thể kích hoạt cùng kỹ năng nhiều lần. Bấm tên để xem trận đã kích hoạt, hoặc bấm số đội hình trang bị để xem cả trận chưa kích hoạt.">
      {!data.skills.length ? <p>Chưa ghi nhận kỹ năng.</p> : <StatisticsTable
        scope="skills" title="Kỹ năng" rows={skills} search={s => s.skillName + ' ' + s.skillCode}
        minimum={['Số lần kích hoạt tối thiểu', s => s.uses]}
        columns={[
          ['Kỹ năng', s => s.skillName], ['Đội hình trang bị', s => s.matches],
          ['Đội hình đã kích hoạt', s => s.activated], ['Tổng lần kích hoạt', s => s.uses]
        ]}>
        {s => <tr key={s.skillId}>
            <td><Link {...skillLink(s.skillId)} className="inline-flex items-center gap-2 font-bold text-gold-500 hover:underline">
              {s.skillName}<ArrowRight size={15} aria-hidden />
            </Link></td>
            <td className="text-right"><Link {...skillLink(s.skillId, true)} aria-label={'Trận trang bị ' + s.skillName}
              className="block py-2 text-[#326484] hover:underline"><Magnitude value={s.matches} max={maximum} color="blue" label={num(s.matches)} /></Link></td>
            <td className="text-right"><Link {...skillLink(s.skillId)} className="font-semibold text-gold-500 hover:underline">
              {num(s.activated)}
            </Link></td>
            <td className="text-right"><Link {...skillLink(s.skillId)} aria-label={'Trận kích hoạt ' + s.skillName}
              className="block py-2 text-gold-500 hover:underline"><Magnitude value={s.uses} max={maximum} color="gold" label={num(s.uses)} /></Link></td>
          </tr>}
      </StatisticsTable>}
    </Card>
  </>;
}
