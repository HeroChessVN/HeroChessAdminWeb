import { OutcomeBars } from './OutcomeBars';
import { searchText as normalize } from '../../lib/statisticsTable';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Search } from 'lucide-react';
import { playerBatch, playerBatchSize, type AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { formatNumber } from '../../lib/format';
import { StatisticsCard } from './StatisticsUI';
import type { MatchTrendDay } from './TrendPlot';
import { matchLabel } from '../../lib/matchLabels';
import type { AdminBalanceAnalyticsDto, AdminTeamTrendDay, AdminHeroTrendDay, AdminHeroWinRateDto } from '../../lib/types';
import { buckets, TrendPlot, useTrendUnit } from './TrendPlot';

const colors = ['#27688c', '#b23e30', '#10715c', '#7952a0', '#92620a', '#a0306e', '#22576a'];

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
  return <StatisticsCard title="Kết quả theo người chơi"
    description="Kết quả tính từ phía từng người chơi, kể cả trận hòa. Nếu chỉ lọc trận thắng, tỷ lệ thắng sẽ là 100%.">
    <div className="mb-4 flex flex-wrap gap-3">
      <label className="grid w-full gap-1 text-sm font-semibold sm:w-56">Chế độ
        <select className="input font-normal" name="mode" value={params.get('mode') ?? ''} onChange={e => filter('mode', e.target.value)}>
          <option value="">Tất cả chế độ</option>
          {['ranked', 'bot', 'custom'].map(k => <option key={k} value={k}>{matchLabel('mode', k)}</option>)}
        </select>
      </label>
      <label className="grid w-full gap-1 text-sm font-semibold sm:w-48">Kết quả
        <select className="input font-normal" name="outcome" value={params.get('outcome') ?? ''} onChange={e => filter('outcome', e.target.value)}>
          <option value="">Tất cả kết quả</option>
          {['win', 'loss', 'draw'].map(k => <option key={k} value={k}>{matchLabel('outcome', k)}</option>)}
        </select>
      </label>
    </div>
    <form className="mb-4 flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      filter('playerSearch', String(new FormData(event.currentTarget).get('keyword') ?? '').trim());
    }}>
      <label className="grid grow gap-1 text-sm font-semibold">Tìm trong tất cả người chơi
        <input className="input font-normal" type="search" name="keyword" maxLength={100} defaultValue={player}
          placeholder="Nhập tên hoặc UID, cách nhau bằng dấu phẩy" />
      </label>
      <button className="rounded-lg bg-gold-500 px-4 py-2 text-sm font-semibold text-white" type="submit">Tìm</button>
      {player && <button type="button" className="px-3 py-2 text-sm" onClick={() => filter('playerSearch', '')}>Xóa tìm kiếm</button>}
    </form>
    {(more || offset > 0) && <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
      <span className="grow text-ink-muted">{players.length ? 'Người chơi ' + formatNumber(offset + 1) + '–' + formatNumber(offset + players.length) + ' theo số trận. Biểu đồ và bảng chỉ tính nhóm này.' : 'Nhóm này không còn dữ liệu.'}</span>
      <button type="button" disabled={!offset} className="font-semibold disabled:opacity-40" onClick={() => filter('playerBatch', String(batch - 1))}>Nhóm trước</button>
      <button type="button" disabled={!more} className="font-semibold disabled:opacity-40" onClick={() => filter('playerBatch', String(batch + 1))}>Nhóm sau</button>
    </div>}
    {players.length ? <Comparison choices={players} kind="players" playerDays={playerDays} range={bounds} period={period} /> :
      <p className="text-sm text-ink-muted">Không có người chơi phù hợp. Hãy đổi chế độ, kết quả hoặc khoảng thời gian.</p>}
    {!!players.length && <>
      <h3 className="mb-3 text-lg font-bold">Kết quả từng người chơi</h3>
      <OutcomeBars group="Người chơi" view="table" rows={players.map(p => {
        const q = new URLSearchParams(params);
        q.set('account', p.id);
        const wins = p.days.reduce((n, d) => n + d.wins, 0);
        const draws = p.days.reduce((n, d) => n + (d.draws ?? 0), 0);
        const decided = p.days.reduce((n, d) => n + d.decided, 0);
        return { key: p.id, label: p.name, uid: p.uid, matches: p.matches, wins, draws, decided,
          losses: decided - wins - draws, winRate: decided ? 100 * wins / decided : null,
          href: '?' + q, historySource: 'Thống kê người chơi' };
      })} />
    </>}
  </StatisticsCard>;
}

export function HeroComparison({ heroes, ...rest }: TimeRange & { heroes: AdminHeroWinRateDto[]; days: AdminHeroTrendDay[] }) {
  return <Comparison {...rest} kind="heroes" choices={heroes.map(h => ({ id: h.heroId, name: h.heroName }))} />;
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
  const button = 'rounded-md px-3 py-2 text-sm font-semibold aria-pressed:bg-panel aria-pressed:text-gold-500 aria-pressed:shadow-sm';
  return <>
    <div className="mb-4 flex flex-wrap gap-3">
      <div role="group" aria-label="Nhóm so sánh" className="flex rounded-lg bg-surface-2 p-1">
        <button type="button" className={button} aria-pressed={!skill} onClick={() => switchFilter('compareGroup', '')}>Phe</button>
        <button type="button" className={button} aria-pressed={skill} onClick={() => switchFilter('compareGroup', 'skill')}>Kỹ năng</button>
      </div>
      {skill && <div role="group" aria-label="Cách tính lượt sử dụng" className="flex rounded-lg bg-surface-2 p-1">
        <button type="button" className={button} aria-pressed={!equipped} onClick={() => switchFilter('compareUsage', '')}>Đã kích hoạt</button>
        <button type="button" className={button} aria-pressed={equipped} onClick={() => switchFilter('compareUsage', 'equipped')}>Đã trang bị</button>
      </div>}
    </div>
    {choices.length ? <Comparison {...rest} key={skill ? 'skills' : 'factions'} choices={choices}
      kind={skill ? (equipped ? 'equipped' : 'activated') : 'factions'} /> :
      <p className="text-sm text-ink-muted">Chưa có dữ liệu {skill ? 'kỹ năng' : 'phe'} trong kỳ.</p>}
  </>;
}

function Comparison({ choices, days, playerDays, kind, period, range }: TimeRange & {
  choices: Choice[]; kind: TrendKind; days?: AdminHeroTrendDay[] | AdminTeamTrendDay[]; playerDays?: Map<string, MatchTrendDay[]>;
}) {
  const hero = kind === 'heroes';
  const player = kind === 'players';
  const noun = player ? 'người chơi' : hero ? 'tướng' : kind === 'factions' ? 'phe' : 'kỹ năng';
  const param = player ? 'comparePlayers' : hero ? 'compare' : kind === 'factions' ? 'compareFactions' : 'compareSkills';
  const title = 'So sánh ' + noun + ' theo thời gian';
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

  return <section className="mb-6 border-y border-[#e4ded3] py-5" aria-label={title}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-lg font-bold">{title}</h3>
    </div>
    <p className="mt-1 text-sm text-ink-muted">
      Tìm để thêm {noun}. Bấm tên trong bảng để xem trận đấu.
    </p>
    <div className="mt-3 rounded-xl border border-[#e4ded3] bg-surface-2 p-3 text-sm"
      onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 grow basis-64">
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input className="input w-full bg-panel" style={{ paddingLeft: '2.4rem' }} type="search"
            aria-label={'Tìm ' + noun + ' để so sánh'} aria-controls="comparison-options"
            placeholder={player ? 'Tìm theo tên hoặc mã người chơi (UID)' : 'Tìm theo tên ' + noun}
            value={search} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
            onChange={e => { setSearch(e.target.value); setOpen(true); }} />
        </label>
        <button type="button" aria-expanded={open} aria-controls="comparison-options"
          className="inline-flex items-center gap-2 rounded-lg border border-[#d1c5b3] bg-panel px-3 py-2 font-semibold text-gold-500 hover:underline"
          onClick={() => setOpen(!open)}>
          {open ? 'Thu gọn' : 'Xem danh sách'} <ChevronDown size={16} aria-hidden className={open ? 'rotate-180' : ''} />
        </button>
      </div>
      <div id="comparison-options" hidden={!open}>
        <p className="mt-3 text-xs text-ink-muted" role="status">{formatNumber(matches.length)} {noun} phù hợp</p>
        <div className="mt-1 grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {matches.map(h => <label key={h.id} className="flex cursor-pointer items-center gap-2 rounded-md p-2 hover:bg-panel">
            <input type="checkbox" checked={ids.includes(h.id)} onChange={() => toggle(h.id)} className="size-4 accent-gold-500" />
            <span className="min-w-0 break-words">{h.name}{h.uid && <span className="block text-xs text-ink-muted">{h.uid}</span>}</span>
          </label>)}
          {!matches.length && <p>Không tìm thấy {noun}.</p>}
        </div>
      </div>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold">Đã chọn ({formatNumber(ids.length)})</span>
      {ids.length > 0 && <button type="button" className="px-2 py-2 font-semibold text-gold-500 hover:underline" onClick={() => select([])}>Bỏ chọn tất cả</button>}
    </div>
    {!lines.length ? <p className="mt-3 text-sm text-ink-muted">Chọn {noun} phù hợp với bộ lọc để xem biểu đồ.</p> :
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
