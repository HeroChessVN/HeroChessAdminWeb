import { Operations } from '../components/analytics/Operations';
import { StatisticsTable } from '../components/analytics/StatisticsTable';
import { enoughData, sampleLabel } from '../lib/trends';
import { HeroComparison, TeamComparison, PlayerComparison, type ComparisonPlayer } from '../components/analytics/HeroComparison';
import { BotDifficultyTrend } from '../components/analytics/BotDifficultyTrend';
import { HeroScatter, HeroBars, Magnitude, comparisonRule, missingForComparison, qualifies, rate, ratio } from '../components/analytics/BalanceCharts';
import { balanceLink, balanceParams, useBalanceScroll } from '../lib/balanceNavigation';
import { HeroHistory } from '../components/analytics/HeroHistory';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Scale, Swords, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, PERMISSION_ANALYTICS, PERMISSION_READ } from '../lib/permissions';
import { AnalyticsPeriodSelect } from '../components/AnalyticsPeriodSelect';
import { Metric, StatisticsCard as Card, useChartView } from '../components/analytics/StatisticsUI';
import { OutcomeBars, type OutcomeRow } from '../components/analytics/OutcomeBars';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { periodQuery, playerBatch, type AnalyticsPeriod } from '../lib/analyticsPeriod';
import { api, buildQuery } from '../lib/api';
import { classLabel } from '../lib/classLabel';
import { formatNumber as num, formatPercent as pct } from '../lib/format';
import { matchLabel } from '../lib/matchLabels';
import type { AdminBalanceAnalyticsDto, AdminBotAnalyticsDto, AdminHeroWinRateDto } from '../lib/types';
import { useResource } from '../lib/useResource';

const tabs = [['heroes', 'Tướng'], ['teams', 'Phe và kỹ năng'], ['bot', 'Độ khó của máy'], ['players', 'Người chơi']] as const;

export function BalancePage({ overview = false }: { overview?: boolean }) {
  const [params, setParams] = useSearchParams();
  const { permissions } = useAuth();
  const value = params.get('period');
  const period: AnalyticsPeriod = value === '7' || value === '90' || value === 'all' ? value : '30';
  const section = overview ? 'overview' : tabs.find(([key]) => key === params.get('section'))?.[0] ?? 'heroes';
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
  if (!allowed && overview && !subject) return <Operations />;
  if (!allowed) return <Card title="Tổng quan">Bạn cần quyền Thống kê để xem báo cáo này.</Card>;
  if (subject) return <HeroHistory bot={bot} team={team} key={(team ?? (account ? 'player-' : 'hero-')) + subject} subject={subject} personal={!!account} ranked={ranked && !account && !params.has('hero')} period={period} overview={overview} />;
  const botHistory = balanceLink(params, 'bot') + '&report=bot';
  const botRows = data && 'botMatches' in data ? data.byDifficulty.map(row => ({
    ...row, key: row.difficulty, historySource: 'Độ khó của máy',
    href: botHistory + '&difficulty=' + encodeURIComponent(row.difficulty),
    label: row.difficulty === 'unknown' ? 'Chưa xác định' : matchLabel('difficulty', row.difficulty),
    wins: row.losses, losses: row.wins, winRate: ratio(row.losses, row.matches)
  })) : [];
  return <div className="space-y-5">
    {overview && <><Operations /><h2 className="pt-2 text-xl font-semibold">Cân bằng game</h2></>}
    <div className="flex flex-wrap-reverse items-end justify-between gap-x-6 gap-y-2 border-b border-border">
      <nav aria-label="Phân tích cân bằng" className="page-tabs mb-0 border-b-0">
        {hasPermission(permissions, PERMISSION_READ) && <Link to={balanceLink(params, 'overview')} aria-current={overview ? 'page' : undefined} className="page-tab">Tổng quan</Link>}
        {tabs.map(([key, label]) => <Link key={key} to={balanceLink(params, key)}
          aria-current={section === key ? 'page' : undefined} className="page-tab">{label}</Link>)}
      </nav>
      <div className="pb-2" title="Tính theo ngày kết thúc trận, giờ Việt Nam">
        <AnalyticsPeriodSelect value={period} onChange={next => setParams(balanceParams(params, section, next))} />
      </div>
    </div>
    {resource.error ? <ErrorState error={resource.error} onRetry={resource.reload} /> :
      resource.loading || !data ? <Skeleton className="h-64 w-full" /> :
      'players' in data ? <PlayerComparison players={data.players} period={period} range={data.range} /> :
      'botMatches' in data ? <>
        <BotDifficultyTrend key={period} period={period} range={data.range} rows={data.difficultyTrend} />
        <Outcomes title="Kết quả theo độ khó" description="Kết quả tính từ phía người chơi." group="Độ khó" rows={botRows}
          action={<Link className="btn btn-secondary" to={botHistory}
            state={{ previousHistory: { name: 'Độ khó của máy', steps: 1, visit: botHistory } }}>Lịch sử đấu với máy</Link>} />
      </> : !data.matchCount ? <Card title="Chưa có trận xếp hạng trong kỳ">Hãy chọn khoảng thời gian dài hơn.</Card> :
      overview ? <Overview data={data} period={period} /> : section === 'teams' ? <Teams data={data} period={period} /> : <Heroes data={data} period={period} />}
  </div>;
}

// Kết quả thắng, hòa, thua: xem bảng hoặc biểu đồ, không lặp cùng số liệu hai lần.
function Outcomes({ title, description, group, rows, action }: {
  title: string; description: string; group: string; rows: OutcomeRow[]; action?: ReactNode;
}) {
  const { chart, control } = useChartView();
  return <Card title={title} description={description} actions={<>{action}{control}</>}>
    <OutcomeBars group={group} view={chart ? 'chart' : 'table'} rows={rows} />
  </Card>;
}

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
  const metricLink = 'group relative rounded-card focus-visible:outline-gold-500 [&>div]:transition-colors [&>div]:hover:border-gold-500';
  const arrow = <ArrowRight size={16} aria-hidden className="absolute right-4 top-5 text-ink-dim motion-safe:transition-transform group-hover:translate-x-0.5 group-hover:text-gold-500" />;
  return <>
    <div className="grid gap-3 sm:grid-cols-3">
      <Link className={metricLink} to={balanceLink(params, 'overview') + '&report=ranked'}>
        <Metric icon={Swords} label="Trận xếp hạng" value={num(data.matchCount)} hint={num(data.playerMatchCount) + ' đội hình người chơi'} />
        {arrow}
      </Link>
      <Link className={metricLink} to={balanceLink(params, 'overview') + '&report=first'}>
        <Metric icon={Scale} label="Bên đi trước thắng" value={pct(first.value)} hint={'Tính trên ' + num(first.sampleSize) + ' trận' + (enoughData(first.sampleSize) ? '' : ' · ' + sampleLabel(first.sampleSize))} />
        {arrow}
      </Link>
      <Link className={metricLink} to={'/statistics?section=heroes&sample=eligible&period=' + period}>
        <Metric icon={Users} label="Tướng đủ dữ liệu" value={num(eligible.length) + ' / ' + num(data.heroes.length)} hint={num(data.heroes.length - eligible.length) + ' tướng chưa đủ dữ liệu'} />
        {arrow}
      </Link>
    </div>
    <HeroScatter data={data} />
    <Card title="Tướng nổi bật" description={comparisonRule}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(sorts) as Sort[]).map(sort => {
          const byRate = sort === 'high' || sort === 'low';
          const rows = ordered(byRate ? eligible : data.heroes, sort);
          const hero = rows[0];
          const tied = rows.filter(h => byRate ? rate(h) === rate(hero!) : h.picks === hero!.picks).length;
          return <div key={sort} className="relative rounded-card border border-border p-4 transition-colors hover:border-gold-500">
            <Link to={'/statistics?period=' + period + '&section=heroes&sort=' + sort}
              className="text-body-medium text-text-secondary after:absolute after:inset-0">{sorts[sort]} nhất</Link>
            {hero ? <>
              <p className="text-title-1-medium tabular-nums">{pct(byRate ? rate(hero) : ratio(hero.picks, data.playerMatchCount))}</p>
              <p className="mt-2 text-sm"><Link className="relative z-10 font-semibold text-gold-500 hover:underline" title="Xem các trận có tướng này"
                to={balanceLink(params, 'overview') + '&hero=' + hero.heroId}>{hero.heroName}</Link>
                {tied > 1 && <span className="text-ink-muted"> và {num(tied - 1)} tướng đồng hạng</span>}</p>
              <p className="text-xs text-ink-muted">{byRate ? num(hero.exclusiveWins) + ' thắng / ' + num(hero.exclusiveMatches) + ' trận' :
                num(hero.picks) + ' / ' + num(data.playerMatchCount) + ' đội hình'}</p>
            </> : <p className="mt-2 text-sm text-ink-muted">Chưa đủ dữ liệu để so sánh</p>}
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
  const { chart, control } = useChartView();
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (key === 'sort') next.delete('table.heroes.sort');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  return <>
    {!!rows.length && !!data.heroTrend?.length && <HeroComparison heroes={rows} days={data.heroTrend} period={period} range={data.range} />}
    <Card>
      <StatisticsTable scope="heroes" title="Tướng" heading="Hiệu quả từng tướng" rows={rows}
        search={h => h.heroName + ' ' + h.heroCode + ' ' + classLabel(h.classCode)}
        minimum={['Lượt chọn từ', h => h.picks]}
        filters={<>
          <select className="input" aria-label="Loại quân" value={group} onChange={e => update('class', e.target.value)}>
            <option value="">Loại quân</option>
            {classes.map(code => <option key={code} value={code}>{classLabel(code)}</option>)}
          </select>
          <select className="input" aria-label="Điều kiện so sánh" value={sample} onChange={e => update('sample', e.target.value)}>
            <option value="">Dữ liệu</option>
            <option value="eligible">Đủ dữ liệu ({num(eligibleCount)})</option>
            <option value="insufficient">Chưa đủ ({num(byClass.length - eligibleCount)})</option>
          </select>
          {chart && <select className="input" aria-label="Thứ tự biểu đồ" value={sort} onChange={e => update('sort', e.target.value)}>
            {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>}
        </>}
        actions={control}
        chart={chart ? page => <HeroBars rows={page} total={data.playerMatchCount} /> : undefined}
        columns={[
          ['Tướng', h => h.heroName], ['Người chọn', h => h.playerCount],
          ['Lượt chọn', h => h.picks], ['Tỷ lệ chọn', h => ratio(h.picks, data.playerMatchCount)],
          ['Trận tính tỷ lệ', h => h.exclusiveMatches], ['Thắng', h => h.exclusiveWins],
          ['Hòa', h => h.exclusiveDraws], ['Thua', h => h.exclusiveMatches - h.exclusiveWins - h.exclusiveDraws],
          ['Tỷ lệ thắng', rate, qualifies]
        ]}>
      {h => <tr key={h.heroId} className="relative hover:bg-surface-2 focus-within:bg-surface-2">
        <td className="whitespace-nowrap"><Link className="inline-flex items-center gap-1 font-bold text-gold-500 after:absolute after:inset-0"
          to={'?' + params + '&hero=' + h.heroId} aria-label={'Xem trận đấu của ' + h.heroName}>{h.heroName}<ArrowRight size={14} /></Link><div className="text-xs text-ink-muted">{classLabel(h.classCode)}</div></td>
        <td>{num(h.playerCount)}</td><td>{num(h.picks)}</td>
        <td>{pct(ratio(h.picks, data.playerMatchCount))}</td>
        {[h.exclusiveMatches, h.exclusiveWins, h.exclusiveDraws, h.exclusiveMatches - h.exclusiveWins - h.exclusiveDraws].map((n, i) =>
          <td key={i} className="tabular-nums">{num(n)}</td>)}
        <td className="font-bold">{pct(rate(h))}{!qualifies(h) && <div className="text-xs font-normal text-ink-muted">{missingForComparison(h)}</div>}</td>
      </tr>}
      </StatisticsTable>
      <details className="mt-3 text-sm text-ink-muted">
        <summary className="w-fit cursor-pointer text-gold-500">Cách tính số liệu</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Tỷ lệ thắng: số trận thắng chia cho số trận chỉ một bên chọn tướng này.</li>
          <li>Tỷ lệ chọn: phần trăm đội hình có tướng này, kể cả khi cả hai bên cùng chọn.</li>
          <li>{comparisonRule} Khi sắp theo tỷ lệ thắng, tướng chưa đủ dữ liệu nằm cuối danh sách.</li>
        </ul>
      </details>
    </Card>
    {chart && !!rows.length && <HeroScatter data={{ ...data, heroes: rows }} />}
  </>;
}

function Teams({ data, period }: { data: AdminBalanceAnalyticsDto & { range: ReturnType<typeof periodQuery> }; period: AnalyticsPeriod }) {
  const [params] = useSearchParams();
  // Đội hình và lượt kích hoạt là hai đơn vị khác nhau nên mỗi cột có thang riêng.
  const mostMatches = Math.max(0, ...data.skills.map(s => s.matches));
  const mostUses = Math.max(0, ...data.skills.map(s => s.uses));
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
    {!!data.teamTrend?.length && <TeamComparison data={data} days={data.teamTrend} period={period} range={data.range} />}
    <Outcomes title="Kết quả theo phe" description="Mỗi đội hình tính một lần cho từng phe có mặt." group="Phe" rows={factions} />
    <Card>
      {!data.skills.length ? <p>Chưa ghi nhận kỹ năng.</p> : <StatisticsTable
        scope="skills" title="Kỹ năng" heading="Kỹ năng đội hình" rows={skills} search={s => s.skillName + ' ' + s.skillCode}
        minimum={['Lượt kích hoạt từ', s => s.uses]}
        columns={[
          ['Kỹ năng', s => s.skillName], ['Đội hình trang bị', s => s.matches],
          ['Đội hình đã kích hoạt', s => s.activated], ['Tổng lần kích hoạt', s => s.uses]
        ]}>
        {s => <tr key={s.skillId}>
            <td><Link {...skillLink(s.skillId)} className="inline-flex items-center gap-2 font-bold text-gold-500 hover:underline">
              {s.skillName}<ArrowRight size={15} aria-hidden />
            </Link></td>
            <td><Link {...skillLink(s.skillId, true)} aria-label={'Trận trang bị ' + s.skillName}
              className="block py-2 text-chart-1 hover:underline"><Magnitude value={s.matches} max={mostMatches} color="blue" label={num(s.matches)} /></Link></td>
            <td><Link {...skillLink(s.skillId)} className="font-semibold text-gold-500 hover:underline">
              {num(s.activated)}
            </Link></td>
            <td><Link {...skillLink(s.skillId)} aria-label={'Trận kích hoạt ' + s.skillName}
              className="block py-2 text-gold-500 hover:underline"><Magnitude value={s.uses} max={mostUses} color="gold" label={num(s.uses)} /></Link></td>
          </tr>}
      </StatisticsTable>}
    </Card>
  </>;
}
