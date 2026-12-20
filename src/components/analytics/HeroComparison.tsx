import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, Search, X } from 'lucide-react';
import type { AnalyticsPeriod } from '../../lib/analyticsPeriod';
import { formatNumber, formatPercent } from '../../lib/format';
import { StatisticsCard } from './StatisticsUI';
import type { MatchTrendDay } from './TrendPlot';
import { matchLabel } from '../../lib/matchLabels';
import type { AdminBalanceAnalyticsDto, AdminTeamTrendDay, AdminHeroTrendDay, AdminHeroWinRateDto } from '../../lib/types';
import { buckets, dateLabel, TrendPlot, useTrendUnit } from './TrendPlot';

const colors = ['#27688c', '#b23e30', '#10715c', '#7952a0', '#92620a', '#a0306e', '#22576a'];
const patterns = [undefined, '7 3', '3 3', '9 3 2 3'];
const normalize = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd');

type TimeRange = { period: AnalyticsPeriod; range: { from?: string; to?: string } };
type TrendKind = 'players' | 'heroes' | 'factions' | 'equipped' | 'activated';
type Choice = { id: string; name: string; uid?: string };
export type ComparisonPlayer = { id: string; name: string; uid: string; matches: number; days: MatchTrendDay[] };

export function PlayerComparison({ players, period, range }: TimeRange & { players: ComparisonPlayer[] }) {
  const [params, setParams] = useSearchParams();
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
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
    description="Kết quả tính từ phía từng người chơi, kể cả trận hòa. Bấm tên người chơi dưới biểu đồ để xem lịch sử trận đấu.">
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
    {players.length ? <Comparison choices={players} kind="players" playerDays={playerDays} range={bounds} period={period} /> :
      <p className="text-sm text-ink-muted">Không có người chơi phù hợp. Hãy đổi chế độ, kết quả hoặc khoảng thời gian.</p>}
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
  const { unit, controls, hover, setHover } = useTrendUnit(period);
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
    return { key, color: colors[i % colors.length]!, dash: patterns[i % patterns.length],
      radius: 2 + (i % 4) * 1.8, points: buckets(rows, unit, range.from, range.to) };
  }) : [], [selection, days, playerDays, kind, unit, range]);
  const points = lines[0]?.points ?? [];
  const maxMatches = player ? lines.reduce((max, line) => line.points.reduce((n, p) => Math.max(n, p.matches), max), 0) : 0;
  const matchScale = Math.max(1, Math.ceil(maxMatches / 4)) * 4;
  const active = hover !== null && hover < points.length ? hover :
    points.reduce((last, p, i) => p.lineups || (player && lines.some(l => l.points[i]?.matches)) ? i : last, 0);
  const current = points[active];
  const date = current ? dateLabel(current.day) + (current.until === current.day ? '' : ' – ' + dateLabel(current.until)) : '';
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
      {controls}
    </div>
    <p className="mt-1 text-sm text-ink-muted">
      Nhập tên hoặc bấm “Xem danh sách”. Đánh dấu {noun} muốn so sánh trên cả hai biểu đồ. Bấm dấu × để bỏ chọn.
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
      {lines.map(line => {
        const name = available.get(line.key)!.name;
        return <button key={line.key} type="button" onClick={() => toggle(line.key)} aria-label={'Bỏ chọn ' + name}
          style={{ color: line.color }} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-current px-3 py-2 font-bold">
          <svg width="22" height="6" aria-hidden><path d="M0 3H22" stroke="currentColor" strokeWidth="3" strokeDasharray={line.dash} /></svg>
          <span className="min-w-0 break-words text-left">{name}{player && <span className="block text-xs font-normal">{available.get(line.key)!.uid}</span>}</span><X size={14} aria-hidden />
        </button>;
      })}
      {ids.length > 0 && <button type="button" className="px-2 py-2 font-semibold text-gold-500 hover:underline" onClick={() => select([])}>Bỏ chọn tất cả</button>}
    </div>
    {!current ? <p className="mt-3 text-sm text-ink-muted">Chọn {noun} phù hợp với bộ lọc để xem biểu đồ.</p> : <>
      <p className="mt-3 text-sm text-ink-muted">
        Mỗi màu và kiểu nét ứng với một {noun}. Di chuột, chạm hoặc dùng phím mũi tên để xem cùng một mốc trên cả hai biểu đồ. Dấu — nghĩa là chưa đủ dữ liệu.
      </p>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {(['win', 'pick'] as const).map(metric => {
          const volume = player && metric === 'pick';
          const label = volume ? 'Số trận chơi' : metric === 'win' ? 'Tỷ lệ thắng' : hero ? 'Tỷ lệ chọn' : 'Tỷ lệ sử dụng';
          const series = lines.map(line => ({ ...line, values: line.points.map(p => volume ? p.matches * 100 / matchScale : p[metric]) }));
          const valueText = [date, ...series.map(s => available.get(s.key)!.name + ' ' + (volume ? formatNumber(s.points[active]!.matches) : formatPercent(s.values[active])))].join(', ');
          return <figure key={metric} aria-label={label + ' theo ' + noun} className="min-w-0 pb-8">
            <figcaption className="mb-5 font-bold">{label}</figcaption>
            {series.some(s => s.values.some(v => v !== null)) ?
              <TrendPlot points={points} unit={unit} active={active} setHover={setHover} series={series} matchScale={volume ? matchScale : undefined} valueText={valueText} labelText={label + ' theo thời gian'} /> :
              <p className="grid h-52 place-items-center rounded-xl bg-surface-2 px-4 text-center text-sm text-ink-muted sm:h-60">Chưa có trận đủ dữ liệu để tính {label.toLowerCase()}.</p>}
          </figure>;
        })}
      </div>
      <div aria-live="polite" className="mt-3 rounded-xl bg-surface-2 p-3 text-sm tabular-nums">
        <strong>{date}</strong>
        {lines.map(line => {
          const p = line.points[active]!;
          const choice = available.get(line.key)!;
          const history = new URLSearchParams(params);
          history.set('account', line.key);
          return <div key={line.key} className="mt-2 grid gap-1 border-t border-[#e4ded3] pt-2 sm:grid-cols-3">
            {player ? <Link to={'?' + history} state={{ previousHistory: { name: 'Thống kê người chơi', steps: 1, visit: history.toString() } }}
              className="min-w-0 break-words font-bold hover:underline" style={{ color: line.color }}>
              {choice.name} → <span className="block text-xs font-normal text-ink-muted">{choice.uid}</span>
            </Link> : <strong style={{ color: line.color }}>{choice.name}</strong>}
            <span>Thắng <b>{formatPercent(p.win)}</b>{p.decided > 0 && ' (' + formatNumber(p.wins) + '/' + formatNumber(p.decided) + (hero || player ? ' trận)' : ' đội hình)')}</span>
            {player ? <span>Số trận chơi <b>{formatNumber(p.matches)}</b></span> : <span>{hero ? 'Chọn' : 'Sử dụng'} <b>{formatPercent(p.pick)}</b>{p.lineups > 0 && ' (' + formatNumber(p.picks) + '/' + formatNumber(p.lineups) + ' đội hình)'}</span>}
          </div>;
        })}
      </div>
    </>}
  </section>;
}
