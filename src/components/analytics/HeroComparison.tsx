import { OutcomeBars } from './OutcomeBars';
import { searchText as normalize } from '../../lib/statisticsTable';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Search } from 'lucide-react';
import { playerBatch, playerBatchSize, type AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { formatNumber } from '../../lib/format';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Segmented } from '../ui/Segmented';
import { StatisticsCard } from './StatisticsUI';
import type { MatchTrendDay } from './TrendPlot';
import { matchLabel } from '../../lib/matchLabels';
import type { AdminBalanceAnalyticsDto, AdminTeamTrendDay, AdminHeroTrendDay, AdminHeroWinRateDto } from '../../lib/types';
import { buckets, TrendPlot, useTrendUnit } from './TrendPlot';

// Viết đủ tên biến: Tailwind chỉ giữ biến màu mà nó thấy nguyên văn trong code.
const colors = ['var(--color-chart-1)', 'var(--color-chart-2)', 'var(--color-chart-3)', 'var(--color-chart-4)', 'var(--color-chart-5)', 'var(--color-chart-6)', 'var(--color-chart-7)'];

type TimeRange = { period: AnalyticsPeriod; range: { from?: string; to?: string } };
type TrendKind = 'players' | 'heroes' | 'factions' | 'equipped' | 'activated';
type Choice = { id: string; name: string; uid?: string };
export type ComparisonPlayer = { id: string; name: string; uid: string; matches: number; days: MatchTrendDay[] };

export function PlayerComparison({ players: rows, period, range }: TimeRange & { players: ComparisonPlayer[] }) {
  const [params, setParams] = useSearchParams();
  const { player, offset } = playerBatch(params);
  const batch = offset / playerBatchSize + 1;
  const more = rows.length > playerBatchSize;
  const players = useMemo(() => rows.slice(0, playerBatchSize), [rows]);
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('table.players.page');
    if (key !== 'playerBatch') next.delete('playerBatch');
    if (key === 'playerBatch' || key === 'playerSearch') {
      next.delete('comparePlayers');
      next.delete('table.players.q');
    }
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  const playerDays = useMemo(() => new Map(players.map(p => [p.id, p.days])), [players]);
  const bounds = useMemo(() => {
    if (range.from || !players.length) return range;
    let from = players[0]!.days[0]!.day;
    let to = from;
    for (const p of players) {
      const last = p.days[p.days.length - 1]!.day;
      if (p.days[0]!.day < from) from = p.days[0]!.day;
      if (last > to) to = last;
    }
    return { from, to };
  }, [players, range]);
  return <>
    {!!players.length && <StatisticsCard title="So sánh theo thời gian">
      <Comparison choices={players} kind="players" playerDays={playerDays} range={bounds} period={period} />
    </StatisticsCard>}
    <StatisticsCard title="Kết quả từng người chơi" filters={<>
      <form className="relative" onSubmit={event => {
        event.preventDefault();
        filter('playerSearch', String(new FormData(event.currentTarget).get('keyword') ?? '').trim());
      }}>
        <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" aria-hidden />
        <input className="input pl-8" type="search" name="keyword" maxLength={100} defaultValue={player} key={player}
          aria-label="Tìm người chơi" placeholder="Tên hoặc UID, nhấn Enter"
          title="Tìm nhiều người bằng cách cách nhau bằng dấu phẩy"
          onChange={event => { if (!event.target.value && player) filter('playerSearch', ''); }} />
      </form>
      <select className="input" aria-label="Chế độ" value={params.get('mode') ?? ''} onChange={e => filter('mode', e.target.value)}>
        <option value="">Chế độ</option>
        {['ranked', 'bot', 'custom'].map(k => <option key={k} value={k}>{matchLabel('mode', k)}</option>)}
      </select>
      <select className="input" aria-label="Kết quả" value={params.get('outcome') ?? ''} onChange={e => filter('outcome', e.target.value)}>
        <option value="">Kết quả</option>
        {['win', 'loss', 'draw'].map(k => <option key={k} value={k}>{matchLabel('outcome', k)}</option>)}
      </select>
    </>}>
      {players.length ? <OutcomeBars group="Người chơi" view="table" rows={players.map(p => {
        const q = new URLSearchParams(params);
        q.set('account', p.id);
        const wins = p.days.reduce((n, d) => n + d.wins, 0);
        const draws = p.days.reduce((n, d) => n + (d.draws ?? 0), 0);
        const decided = p.days.reduce((n, d) => n + d.decided, 0);
        return { key: p.id, label: p.name, uid: p.uid, matches: p.matches, wins, draws, decided,
          losses: decided - wins - draws, winRate: decided ? 100 * wins / decided : null,
          href: '?' + q, historySource: 'Thống kê người chơi' };
      })} /> : <EmptyState title="Không có người chơi phù hợp" description="Hãy đổi chế độ, kết quả hoặc khoảng thời gian." />}
      {(more || offset > 0) && <footer className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <p className="grow text-xs text-ink-muted">Bảng và biểu đồ tính nhóm người chơi {formatNumber(offset + 1)}–{formatNumber(offset + players.length)}, xếp theo số trận.</p>
        <Button disabled={!offset} onClick={() => filter('playerBatch', String(batch - 1))}>Nhóm trước</Button>
        <Button disabled={!more} onClick={() => filter('playerBatch', String(batch + 1))}>Nhóm sau</Button>
      </footer>}
    </StatisticsCard>
  </>;
}

export function HeroComparison({ heroes, ...rest }: TimeRange & { heroes: AdminHeroWinRateDto[]; days: AdminHeroTrendDay[] }) {
  return <StatisticsCard title="So sánh theo thời gian">
    <Comparison {...rest} kind="heroes" choices={heroes.map(h => ({ id: h.heroId, name: h.heroName }))} />
  </StatisticsCard>;
}

export function TeamComparison({ data, ...rest }: TimeRange & { data: AdminBalanceAnalyticsDto; days: AdminTeamTrendDay[] }) {
  const [params, setParams] = useSearchParams();
  const skill = params.get('compareGroup') === 'skill';
  const equipped = params.get('compareUsage') === 'equipped';
  function switchFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const choices = skill ? data.skills.map(s => ({ id: s.skillId, name: s.skillName })) :
    data.factions.map(f => ({ id: f.factionCode, name: matchLabel('faction', f.factionCode) }));
  return <StatisticsCard title="So sánh theo thời gian"
    description="Tỷ lệ thắng tính trong số đội hình có dùng phe hoặc kỹ năng đã chọn."
    actions={<>
      {skill && <Segmented label="Cách tính lượt sử dụng" value={equipped ? 'equipped' : ''}
        options={[['', 'Đã kích hoạt'], ['equipped', 'Đã trang bị']]} onChange={value => switchFilter('compareUsage', value)} />}
      <Segmented label="Nhóm so sánh" value={skill ? 'skill' : ''}
        options={[['', 'Phe'], ['skill', 'Kỹ năng']]} onChange={value => switchFilter('compareGroup', value)} />
    </>}>
    {choices.length ? <Comparison {...rest} key={skill ? 'skills' : 'factions'} choices={choices}
      kind={skill ? (equipped ? 'equipped' : 'activated') : 'factions'} /> :
      <p className="text-sm text-ink-muted">Chưa có dữ liệu {skill ? 'kỹ năng' : 'phe'} trong kỳ.</p>}
  </StatisticsCard>;
}

function Comparison({ choices, days, playerDays, kind, period, range }: TimeRange & {
  choices: Choice[]; kind: TrendKind; days?: AdminHeroTrendDay[] | AdminTeamTrendDay[]; playerDays?: Map<string, MatchTrendDay[]>;
}) {
  const hero = kind === 'heroes';
  const player = kind === 'players';
  const noun = player ? 'người chơi' : hero ? 'tướng' : kind === 'factions' ? 'phe' : 'kỹ năng';
  const param = player ? 'comparePlayers' : hero ? 'compare' : kind === 'factions' ? 'compareFactions' : 'compareSkills';
  const [params, setParams] = useSearchParams();
  const { unit, controls } = useTrendUnit(period);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const available = new Map(choices.map(choice => [choice.id, choice]));
  const requested = params.get(param);
  const ids = requested === null ? choices.slice(0, 3).map(h => h.id)
    : [...new Set(requested.split(','))].filter(id => available.has(id));
  const selection = ids.join(',');
  const lines = useMemo(() => selection ? selection.split(',').map((key, i) => {
    const rows = playerDays?.get(key) ?? days?.map(day => {
      if (!('heroes' in day)) {
        const count = kind === 'heroes' || kind === 'players' ? undefined : day[kind][key];
        return { day: day.day, lineups: day.lineups, picks: count?.uses ?? 0,
          wins: count?.wins ?? 0, decided: count?.uses ?? 0 };
      }
      const stats = day.heroes[key];
      return { day: day.day, lineups: day.lineups, picks: stats?.picks ?? 0,
        wins: stats?.exclusiveWins ?? 0, decided: stats?.exclusiveMatches ?? 0 };
    }) ?? [];
    return { key, color: colors[i % colors.length]!, points: buckets(rows, unit, range.from, range.to) };
  }) : [], [selection, days, playerDays, kind, unit, range]);
  const matches = choices.filter(h => normalize(h.name + ' ' + (h.uid ?? '')).includes(normalize(search.trim())));

  function select(next: string[]) {
    const query = new URLSearchParams(params);
    query.set(param, next.join(',') || 'none');
    setParams(query, { replace: true });
  }
  function toggle(id: string) {
    select(ids.includes(id) ? ids.filter(k => k !== id) : [...ids, id]);
  }

  return <section className="space-y-4" aria-label={'So sánh ' + noun + ' theo thời gian'}>
    <div onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 grow sm:max-w-xs">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
          <input className="input pl-8" type="search"
            aria-label={'Tìm ' + noun + ' để so sánh'} aria-controls="comparison-options"
            placeholder={'Thêm ' + noun + ' để so sánh'}
            value={search} onClick={() => setOpen(true)}
            onChange={e => { setSearch(e.target.value); setOpen(true); }} />
        </div>
        <Button aria-expanded={open} aria-controls="comparison-options" onClick={() => setOpen(!open)}>
          Đã chọn {formatNumber(ids.length)}<ChevronDown size={14} aria-hidden className={'motion-safe:transition-transform ' + (open ? 'rotate-180' : '')} />
        </Button>
        {ids.length > 0 && <Button variant="ghost" onClick={() => select([])}>Bỏ chọn tất cả</Button>}
      </div>
      <div id="comparison-options" hidden={!open} className="mt-2 rounded-card border border-border p-2 text-sm">
        <div className="grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {matches.map(h => <label key={h.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-panel-2">
            <input type="checkbox" checked={ids.includes(h.id)} onChange={() => toggle(h.id)} className="size-4 accent-gold-500" />
            <span className="min-w-0 break-words">{h.name}{h.uid && <span className="block text-xs text-ink-muted">{h.uid}</span>}</span>
          </label>)}
        </div>
        <p className={matches.length ? 'sr-only' : 'p-2 text-ink-muted'} role="status">
          {matches.length ? formatNumber(matches.length) + ' ' + noun + ' phù hợp' : 'Không tìm thấy ' + noun + '.'}</p>
      </div>
    </div>
    {!lines.length ? <p className="text-sm text-ink-muted">Chọn {noun} phù hợp với bộ lọc để xem biểu đồ.</p> :
      <TrendPlot key={[selection, unit, kind, period].join(':')} source={player ? 'Người chơi' : hero ? 'Tướng' : kind === 'factions' ? 'Phe' : 'Kỹ năng'}
        remove={toggle} unit={unit} controls={controls} range={range} team={!hero && !player}
        pick={player ? undefined : hero ? 'Tỷ lệ chọn' : 'Tỷ lệ sử dụng'}
        volume={player ? 'Số trận chơi' : hero ? 'Lượt chọn' : 'Số đội hình sử dụng'}
        lines={lines.map(line => {
          const choice = available.get(line.key)!;
          const q = new URLSearchParams(params);
          q.set(player ? 'account' : hero ? 'hero' : kind === 'factions' ? 'faction' : 'skill', line.key);
          if (kind === 'equipped') q.set('usage', 'equipped');
          return { ...line, label: choice.name, uid: choice.uid, href: '?' + q };
        })} />}
  </section>;
}
