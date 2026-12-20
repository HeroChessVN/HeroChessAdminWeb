import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatNumber as num, formatPercent as pct } from '../../lib/format';
import type { AdminBalanceAnalyticsDto, AdminHeroWinRateDto } from '../../lib/types';
import { StatisticsCard } from './StatisticsUI';

export const minGames = 10;
export const minPlayers = 3;
export const comparisonRule = 'Trong kỳ đã chọn, cần ít nhất ' + minGames +
  ' trận mà chỉ một bên chọn tướng này. Ngoài ra, phải có ít nhất ' + minPlayers + ' người chơi khác nhau từng chọn tướng này.';

export function missingForComparison(h: AdminHeroWinRateDto) {
  const missing = [];
  if (h.exclusiveMatches < minGames) missing.push(num(minGames - h.exclusiveMatches) + ' trận');
  if (h.playerCount < minPlayers) missing.push(num(minPlayers - h.playerCount) + ' người chọn');
  return missing.length ? 'Còn thiếu ' + missing.join(' và ') : '';
}

export const qualifies = (h: AdminHeroWinRateDto) => h.exclusiveMatches >= minGames && h.playerCount >= minPlayers;
export const ratio = (a: number, b: number) => b > 0 ? a * 100 / b : null;
export const rate = (hero: AdminHeroWinRateDto) => ratio(hero.exclusiveWins, hero.exclusiveMatches);

const ticks = [0, 25, 50, 75, 100];
const gold = 'bg-[#a87414]';
const blue = 'bg-[#326484]';

export function HeroScatter({ data }: { data: AdminBalanceAnalyticsDto }) {
  const [params, setParams] = useSearchParams();
  const available = data.heroes.filter(h => h.exclusiveMatches > 0 && data.playerMatchCount > 0);
  const enough = available.filter(qualifies);
  const all = params.get('points') === 'all' || !enough.length;
  const heroes = all ? available : enough;
  const [preview, setPreview] = useState(params.get('focusHero') ?? '');
  function selectHero(id: string) {
    setPreview(id);
    const next = new URLSearchParams(params);
    next.set('focusHero', id);
    setParams(next, { replace: true });
  }
  const selected = heroes.find(h => h.heroId === preview) ?? heroes[0];
  if (!selected) return <StatisticsCard title="Tỷ lệ chọn và tỷ lệ thắng">
    Chưa có trận mà chỉ một bên chọn tướng để so sánh.
  </StatisticsCard>;
  const x = (h: AdminHeroWinRateDto) => h.picks * 100 / data.playerMatchCount;
  const y = (h: AdminHeroWinRateDto) => h.exclusiveWins * 100 / h.exclusiveMatches;
  const url = new URLSearchParams(params);
  url.set('hero', selected.heroId);
  url.set('focusHero', selected.heroId);
  url.set('excludeMirrors', 'true');
  return <StatisticsCard title="Tỷ lệ chọn và tỷ lệ thắng"
    description="Mỗi điểm là một tướng. Càng sang phải, tướng càng được chọn nhiều. Càng lên cao, tỷ lệ thắng càng lớn.">
    <p className="mb-3 text-sm text-ink-muted"><strong>Điều kiện so sánh</strong> · {comparisonRule}</p>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-4 text-ink-muted">
        <span className="inline-flex items-center gap-2"><i className={'size-3 rounded-full ' + blue} />Đủ dữ liệu để so sánh</span>
        <span className="inline-flex items-center gap-2"><i className="size-3 rotate-45 border-2 border-[#a87414]" />Chưa đủ dữ liệu</span>
        <span>{num(heroes.length)} tướng</span>
      </div>
      {!!enough.length && available.length > enough.length &&
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" className="size-4 accent-gold-500" checked={all} onChange={event => {
            const query = new URLSearchParams(params);
            if (event.target.checked) query.set('points', 'all');
            else query.delete('points');
            setParams(query, { replace: true });
          }} />Hiện cả tướng chưa đủ dữ liệu
        </label>}
    </div>
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <figure aria-label="Tương quan tỷ lệ chọn và tỷ lệ thắng" className="min-w-0 text-xs text-ink-muted">
        <figcaption className="mb-5 font-semibold">Tỷ lệ thắng ↑</figcaption>
        <div className="relative ml-11 mr-5 h-56 sm:h-64">
          {ticks.map(tick => <div key={tick} aria-hidden>
            <div className={'absolute inset-x-0 border-t ' + (tick === 50 ? 'border-dashed border-[#998562]' : 'border-[#e4ded3]')} style={{ bottom: tick + '%' }}>
              <span className="absolute right-full mr-2 -translate-y-1/2">{tick}%</span>
            </div>
            <div className="absolute inset-y-0 border-l border-[#e4ded3]" style={{ left: tick + '%' }}>
              <span className="absolute top-full mt-2 -translate-x-1/2">{tick}%</span>
            </div>
          </div>)}
          {heroes.map(h => {
            const active = selected.heroId === h.heroId;
            const label = h.heroName + ' · Chọn ' + pct(x(h)) + ' · Thắng ' + pct(y(h)) + ' · ' + num(h.exclusiveMatches) + ' trận';
            return <button type="button" key={h.heroId} aria-label={label} title={label} aria-pressed={active}
              className={'absolute grid size-6 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full focus-visible:outline-gold-500 ' + (active ? 'z-10 ring-2 ring-gold-500' : '')}
              style={{ left: x(h) + '%', bottom: y(h) + '%' }} onClick={() => selectHero(h.heroId)}
              onFocus={() => setPreview(h.heroId)} onMouseEnter={() => setPreview(h.heroId)}>
              <span className={qualifies(h) ? 'size-3.5 rounded-full border border-white ' + blue : 'size-2.5 rotate-45 border-2 border-[#a87414] bg-white'} />
            </button>;
          })}
        </div>
        <div className="mt-8 text-right font-semibold">Tỷ lệ chọn →</div>
      </figure>
      <div className="flex min-w-0 flex-col justify-center gap-4 rounded-xl bg-surface-2 p-4">
        <label className="grid gap-1 text-xs font-semibold text-ink-muted">Chọn tướng để xem
          <select className="input w-full min-w-0 text-base font-bold text-ink" value={selected.heroId} onChange={e => selectHero(e.target.value)}>
            {heroes.map(h => <option key={h.heroId} value={h.heroId}>{h.heroName}</option>)}
          </select>
        </label>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div><dt>Tỷ lệ chọn</dt><dd className="text-xl font-bold text-[#326484]">{pct(x(selected))}</dd></div>
          <div><dt>Tỷ lệ thắng</dt><dd className="text-xl font-bold text-gold-500">{pct(y(selected))}</dd></div>
        </dl>
        <div className="text-sm text-ink-muted">
          <div>{num(selected.picks)} lượt chọn · {num(selected.playerCount)} người</div>
          <div>{num(selected.exclusiveWins)} thắng / {num(selected.exclusiveMatches)} trận chỉ một bên chọn</div>
          {!qualifies(selected) && <strong className="text-gold-500">{missingForComparison(selected)}</strong>}
        </div>
        <Link to={'?' + url} className="inline-flex items-center gap-2 text-sm font-bold text-gold-500 hover:underline">
          Xem trận chỉ một bên chọn <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
    </div>
  </StatisticsCard>;
}

export function Magnitude({ value, max, color, label }: { value: number | null; max: number; color: 'blue' | 'gold'; label: string }) {
  return <span className="flex min-w-0 items-center gap-2">
    <span aria-hidden className="block h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#eee9df]">
      <span className={'block h-full rounded-full motion-safe:transition-[width] ' + (color === 'blue' ? blue : gold)}
        style={{ width: (value === null || max <= 0 ? 0 : Math.min(100, value * 100 / max)) + '%' }} />
    </span>
    <span className="w-16 text-right text-sm font-semibold tabular-nums">{label}</span>
  </span>;
}

export function HeroBars({ rows, total }: { rows: AdminHeroWinRateDto[]; total: number }) {
  const [params] = useSearchParams();
  return <figure aria-label="So sánh tướng theo trang" className="mb-4">
    <figcaption className="flex flex-wrap gap-4 pb-2 text-sm text-ink-muted">
      <span className="inline-flex items-center gap-2"><i className={'size-3 rounded-sm ' + blue} />Tỷ lệ chọn</span>
      <span className="inline-flex items-center gap-2"><i className={'size-3 rounded-sm ' + gold} />Tỷ lệ thắng</span>
      <span>Thang đo 0–100%</span>
    </figcaption>
    {rows.map(h => {
      const picks = ratio(h.picks, total);
      const wins = rate(h);
      const query = new URLSearchParams(params);
      query.set('hero', h.heroId);
      return <Link key={h.heroId} to={'?' + query}
        className="grid items-center gap-2 border-t border-[#eee9df] py-3 hover:bg-surface-2 sm:grid-cols-[13rem_1fr]">
        <span><strong className="text-gold-500">{h.heroName}</strong>
          <span className="block text-xs text-ink-muted">{num(h.exclusiveMatches)} trận chỉ một bên chọn{qualifies(h) ? '' : ' · ' + missingForComparison(h)}</span>
        </span>
        <span className="grid gap-1">
          <Magnitude value={picks} max={100} color="blue" label={pct(picks)} />
          <Magnitude value={wins} max={100} color="gold" label={pct(wins)} />
        </span>
      </Link>;
    })}
  </figure>;
}
