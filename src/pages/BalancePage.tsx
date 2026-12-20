import { HeroScatter, HeroBars, Magnitude, minGames, minPlayers, qualifies, rate, ratio } from '../components/analytics/BalanceCharts';
import { balanceLink, balanceParams, useBalanceScroll } from '../lib/balanceNavigation';
import { HeroHistory } from '../components/analytics/HeroHistory';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bot, ChartColumn, RefreshCw, Scale, Swords, Users } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, PERMISSION_ANALYTICS, PERMISSION_READ } from '../lib/permissions';
import { AnalyticsPeriodSelect } from '../components/AnalyticsPeriodSelect';
import { Metric, Pager, StatisticsCard as Card, StatisticsHeading } from '../components/analytics/StatisticsUI';
import { OutcomeBars } from '../components/analytics/OutcomeBars';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { periodQuery, type AnalyticsPeriod } from '../lib/analyticsPeriod';
import { api, buildQuery } from '../lib/api';
import { classLabel } from '../lib/classLabel';
import { formatNumber as num, formatPercent as pct } from '../lib/format';
import { matchLabel } from '../lib/matchLabels';
import type { AdminBalanceAnalyticsDto, AdminBotAnalyticsDto, AdminHeroWinRateDto } from '../lib/types';
import { useResource } from '../lib/useResource';

const tabs = [
  ['heroes', 'Tướng', Swords], ['teams', 'Phe và kỹ năng', Users], ['bot', 'Độ khó của máy', Bot]
] as const;
const link = 'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-gold-500 hover:bg-surface-2';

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
  const ranked = report === 'ranked' || report === 'first';
  const team = !account && !params.get('hero') && !ranked && section === 'teams'
    ? params.get('faction') ? 'faction' : params.get('skill') ? 'skill' : undefined : undefined;
  const subject = account || params.get('hero') || (ranked ? report : team ? params.get(team) : null);
  const resource = useResource<AdminBalanceAnalyticsDto | AdminBotAnalyticsDto | null>(signal =>
    !allowed || subject ? Promise.resolve(null) : api.get('/admin/analytics/' + (vsBot ? 'bot' : 'balance') +
      buildQuery({ ...periodQuery(period), mode: vsBot ? undefined : 'ranked' }), signal), [period, vsBot, allowed, subject]);
  const data = resource.data;
  useBalanceScroll(!subject && !resource.loading && !!data);
  if (!allowed) return <Card title="Tổng quan">Cần quyền thống kê để xem dữ liệu cân bằng.</Card>;
  if (subject) return <HeroHistory team={team} key={(team ?? (account ? 'player-' : 'hero-')) + subject} subject={subject} personal={!!account} ranked={ranked && !account && !params.has('hero')} period={period} overview={overview} />;
  const botRows = data && 'botMatches' in data ? data.byDifficulty.map(row => ({
    ...row, key: row.difficulty, label: matchLabel('difficulty', row.difficulty),
    wins: row.losses, losses: row.wins, winRate: ratio(row.losses, row.matches)
  })) : [];
  return <div className="mx-auto max-w-7xl space-y-5">
    <StatisticsHeading icon={Scale} title={overview ? 'Cân bằng trò chơi' : 'Phân tích cân bằng'}
      description={vsBot ? 'Chỉ tính trận đấu với máy đã kết thúc.' : 'Chỉ tính trận xếp hạng đã kết thúc. Khoảng thời gian tính theo ngày tạo trận.'}>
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
      'botMatches' in data ? <Card title="Kết quả theo độ khó" description="Các cột kết quả tính từ phía người chơi.">
        <OutcomeBars group="Độ khó" view="chart" rows={botRows} />
        {!!botRows.length && <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-gold-500">Bảng số liệu</summary>
          <OutcomeBars group="Độ khó" view="table" rows={botRows} />
        </details>}
      </Card> : !data.matchCount ? <Card title="Chưa có trận xếp hạng trong kỳ">Hãy chọn khoảng thời gian dài hơn.</Card> :
      overview ? <Overview data={data} period={period} /> : section === 'teams' ? <Teams data={data} /> : <Heroes data={data} />}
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
const note = 'Chỉ tính kết quả khi một bên chọn tướng đó. Dưới ' + minGames + ' trận như vậy hoặc dưới ' + minPlayers + ' người chọn trong kỳ là mẫu nhỏ.';
function Overview({ data, period }: { data: AdminBalanceAnalyticsDto; period: string }) {
  const [params] = useSearchParams();
  const eligible = data.heroes.filter(qualifies);
  const first = data.firstMoveAdvantage;
  const metricLink = 'group relative rounded-2xl transition-shadow hover:ring-2 hover:ring-gold-500 focus-visible:outline-gold-500 [&>div]:h-full [&>div]:pr-9';
  const arrow = <ArrowRight size={17} aria-hidden className="absolute right-3 top-5 text-gold-500 transition-transform group-hover:translate-x-0.5" />;
  return <>
    <div className="grid gap-3 sm:grid-cols-3">
      <Link className={metricLink} to={balanceLink(params, 'overview') + '&report=ranked'}>
        <Metric icon={Swords} label="Trận xếp hạng" value={num(data.matchCount)} hint={num(data.playerMatchCount) + ' lượt thi đấu'} />
        {arrow}
      </Link>
      <Link className={metricLink} to={balanceLink(params, 'overview') + '&report=first'}>
        <Metric icon={Scale} label="Bên đi trước thắng" value={pct(first.value)} hint={num(first.sampleSize) + ' trận xác định được bên đi trước'} />
        {arrow}
      </Link>
      <Link className={metricLink} to={'/statistics?section=heroes&sample=eligible&period=' + period}>
        <Metric icon={Users} label="Tướng đủ mẫu để so sánh sơ bộ" value={num(eligible.length) + ' / ' + num(data.heroes.length)} hint="Trong số tướng đã được chọn" />
        {arrow}
      </Link>
    </div>
    <HeroScatter data={data} />
    <Card title="Tướng cần xem xét" description={note + ' Đây là tín hiệu để kiểm tra thêm trước khi chỉnh sức mạnh.'}>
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

function Heroes({ data }: { data: AdminBalanceAnalyticsDto }) {
  const [params, setParams] = useSearchParams();
  const sort = (Object.keys(sorts) as Sort[]).find(key => key === params.get('sort')) ?? 'high';
  const group = params.get('class') ?? '';
  const classes = Array.from(new Set(data.heroes.map(h => h.classCode))).filter(Boolean);
  const eligibleOnly = params.get('sample') === 'eligible';
  const rows = ordered(data.heroes.filter(h => (!group || h.classCode === group) && (!eligibleOnly || qualifies(h))), sort);
  const chart = params.get('view') === 'chart';
  const pages = Math.ceil(rows.length / 10);
  const page = Math.min(pages || 1, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  return <Card title="Hiệu quả từng tướng" description={note + ' Tỷ lệ chọn là phần trăm đội hình có tướng đó. Chỉ liệt kê tướng đã được chọn.'}>
    <div className="mb-4 flex flex-wrap gap-2">
      <select className="input sm:w-auto" aria-label="Cỡ mẫu" value={eligibleOnly ? 'eligible' : ''} onChange={e => update('sample', e.target.value)}>
        <option value="">Tất cả cỡ mẫu</option>
        <option value="eligible">Chỉ tướng đủ mẫu ({num(data.heroes.filter(qualifies).length)})</option>
      </select>
      <select className="input sm:w-auto" aria-label="Loại quân" value={group} onChange={e => update('class', e.target.value)}>
        <option value="">Tất cả loại quân</option>
        {classes.map(code => <option key={code} value={code}>{classLabel(code)}</option>)}
      </select>
      <select className="input sm:w-auto" aria-label="Sắp xếp" value={sort} onChange={e => update('sort', e.target.value)}>
        {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label} nhất</option>)}
      </select>
    </div>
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
    {!rows.length ? <p>Chưa có lượt chọn phù hợp.</p> :
      chart ? <HeroBars rows={rows.slice((page - 1) * 10, page * 10)} total={data.playerMatchCount} /> : <div className="table-scroll mb-4"><table className="data-table">
      <thead><tr><th>Tướng</th>{['Người chọn', 'Lượt chọn', 'Tỷ lệ chọn', 'Trận so sánh', 'Thắng', 'Hòa', 'Thua', 'Tỷ lệ thắng'].map(label =>
        <th className="text-right" key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.slice((page - 1) * 10, page * 10).map(h => <tr key={h.heroId} className="relative hover:bg-surface-2 focus-within:bg-surface-2">
        <td className="whitespace-nowrap"><Link className="inline-flex items-center gap-1 font-bold text-gold-500 after:absolute after:inset-0"
          to={'?' + params + '&hero=' + h.heroId} aria-label={'Xem trận đấu của ' + h.heroName}>{h.heroName}<ArrowRight size={14} /></Link><div className="text-xs text-ink-muted">{classLabel(h.classCode)}</div></td>
        <td className="text-right">{num(h.playerCount)}</td><td className="text-right">{num(h.picks)}</td>
        <td className="text-right">{pct(ratio(h.picks, data.playerMatchCount))}</td>
        {[h.exclusiveMatches, h.exclusiveWins, h.exclusiveDraws, h.exclusiveMatches - h.exclusiveWins - h.exclusiveDraws].map((n, i) =>
          <td key={i} className="text-right tabular-nums">{num(n)}</td>)}
        <td className="text-right font-bold">{pct(rate(h))}{!qualifies(h) && <div className="whitespace-nowrap text-xs font-normal text-gold-500">Mẫu nhỏ</div>}</td>
      </tr>)}</tbody>
    </table></div>}
    <Pager page={page} pages={pages} go={value => update('page', String(value))} />
  </Card>;
}

function Teams({ data }: { data: AdminBalanceAnalyticsDto }) {
  const [params] = useSearchParams();
  const maximum = data.skills.reduce((max, s) => Math.max(max, s.uses, s.matches), 0);
  const history = (key: 'faction' | 'skill', id: string, equipped = false) => {
    const next = balanceParams(params, 'teams');
    next.set(key, id);
    if (equipped) next.set('usage', 'equipped');
    return '?' + next;
  };
  function skillLink(id: string, equipped = false) {
    const to = history('skill', id, equipped);
    return { to, state: { previousHistory: { name: 'Phe và kỹ năng', steps: 1, visit: to } } };
  }
  return <>
    <Card title="Kết quả theo phe" description="Mỗi đội hình được tính một lần cho từng phe có mặt. Hai bên có thể cùng dùng một phe.">
      <OutcomeBars group="Phe" view="chart" rows={data.factions.map(f => ({ ...f, key: f.factionCode, href: history('faction', f.factionCode), label: matchLabel('faction', f.factionCode) }))} />
    </Card>
    <Card title="Kỹ năng đội hình" description="Chọn tên kỹ năng để xem các trận đã kích hoạt. Chọn lượt trang bị để xem cả trận chưa dùng kỹ năng.">
      {!data.skills.length ? <p>Chưa ghi nhận kỹ năng.</p> : <div className="table-scroll"><table className="data-table">
        <thead><tr><th>Kỹ năng</th><th className="w-[35%] min-w-40 text-right">Lượt trang bị</th><th className="w-[35%] min-w-40 text-right">Lần kích hoạt</th></tr></thead>
        <tbody>{data.skills.map(s => <tr key={s.skillId}>
            <td><Link {...skillLink(s.skillId)} className="inline-flex items-center gap-2 font-bold text-gold-500 hover:underline">
              {s.skillName}<ArrowRight size={15} aria-hidden />
            </Link></td>
            <td className="text-right"><Link {...skillLink(s.skillId, true)} aria-label={'Trận trang bị ' + s.skillName}
              className="block py-2 text-[#326484] hover:underline"><Magnitude value={s.matches} max={maximum} color="blue" label={num(s.matches)} /></Link></td>
            <td className="text-right"><Link {...skillLink(s.skillId)} aria-label={'Trận kích hoạt ' + s.skillName}
              className="block py-2 text-gold-500 hover:underline"><Magnitude value={s.uses} max={maximum} color="gold" label={num(s.uses)} /></Link></td>
          </tr>)}</tbody>
      </table></div>}
    </Card>
  </>;
}
