import { useState } from 'react';
import { classLabel } from '../../lib/classLabel';
import { formatNumber, formatPercent } from '../../lib/format';
import { matchLabel } from '../../lib/matchLabels';
import type { AdminHeroDto, AdminHeroWinRateDto, ChessClassDto } from '../../lib/types';
import { Button } from '../ui/Button';
import { StatisticsCard as Card } from './StatisticsUI';
import { Drawer } from '../ui/Drawer';
import { EmptyState } from '../ui/EmptyState';
import { OutcomeBars } from './OutcomeBars';

const unknownClass = 'unknown';
const chartLimit = 12;

export function HeroRanking({ heroes, catalog, classes, view, onShowTable, group, onGroupChange, metric, onMetricChange }: {
  heroes: AdminHeroWinRateDto[];
  catalog: AdminHeroDto[] | null;
  classes: ChessClassDto[] | null;
  view: 'chart' | 'table';
  onShowTable: () => void;
  group: string;
  onGroupChange: (group: string) => void;
  metric: 'winRate' | 'picks';
  onMetricChange: (metric: 'winRate' | 'picks') => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const classByHero = new Map((catalog ?? []).map(hero => [hero.id, hero.classCode]));
  const rows = heroes.map(hero => ({ ...hero, classCode: classByHero.get(hero.heroId) ?? unknownClass }));
  const className = (code: string) => code === unknownClass ? 'Chưa xác định loại quân' : classLabel(code, classes);
  const groups = [...new Set(rows.map(hero => hero.classCode))];
  if (group && !groups.includes(group)) groups.push(group);
  groups.sort((a, b) => Number(a === unknownClass) - Number(b === unknownClass) || className(a).localeCompare(className(b), 'vi'));
  const ranked = rows.filter(hero => !group || hero.classCode === group).sort((a, b) =>
    (b[metric] ?? -1) - (a[metric] ?? -1) || b.matches - a.matches || a.heroName.localeCompare(b.heroName, 'vi'));
  const selected = rows.find(hero => hero.heroId === selectedId);
  const max = metric === 'winRate' ? 100 : Math.max(1, ranked[0]?.picks ?? 0);
  const formatMetric = (row: AdminHeroWinRateDto) => metric === 'winRate' ? formatPercent(row.winRate) : formatNumber(row.picks);

  return (
    <Card title="Xếp hạng tướng theo loại quân" description="Tỷ lệ thắng tính trên số trận ghi nhận của từng tướng.">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label>
          <span className="field-label">Loại quân</span>
          <select className="input" value={group} onChange={event => onGroupChange(event.target.value)}>
            <option value="">Tất cả loại quân</option>
            {groups.map(code => <option value={code} key={code}>{className(code)}</option>)}
          </select>
        </label>
        <label>
          <span className="field-label">Xếp hạng theo</span>
          <select className="input" value={metric} onChange={event => onMetricChange(event.target.value === 'picks' ? 'picks' : 'winRate')}>
            <option value="winRate">Tỷ lệ thắng</option><option value="picks">Lượt chọn</option>
          </select>
        </label>
      </div>
      {!ranked.length ? <EmptyState title="Không có tướng phù hợp trong khoảng thời gian này" /> : view === 'chart' ? (
        <div className="space-y-3">
          <ol className="space-y-2">
            {ranked.slice(0, chartLimit).map(row => (
              <li key={row.heroId} className="grid gap-1 rounded-md border border-border px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(7rem,1fr)_6rem] sm:items-center sm:gap-4">
                <div className="min-w-0">
                  <button type="button" className="break-words text-left font-semibold hover:underline" onClick={() => setSelectedId(row.heroId)}>{row.heroName}</button>
                  <p className="text-xs text-ink-muted">{className(row.classCode)} · {formatNumber(row.matches)} trận</p>
                </div>
                <div className="h-2 rounded-full bg-panel-2" aria-hidden>
                  <div className="h-full rounded-full bg-gold-500" style={{ width: `${(row[metric] ?? 0) / max * 100}%` }} />
                </div>
                <span className="text-right tabular-nums" title={row.winRate === null && metric === 'winRate' ? 'Chưa đủ dữ liệu' : undefined}>{formatMetric(row)}</span>
              </li>
            ))}
          </ol>
          {ranked.length > chartLimit && <Button variant="ghost" onClick={onShowTable}>Xem bảng đầy đủ ({formatNumber(ranked.length)} tướng)</Button>}
        </div>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Tướng</th><th>Loại quân</th><th>Phe</th>
              {['Lượt chọn', 'Số trận', 'Thắng', 'Hòa', 'Thua', 'Tỷ lệ chọn', 'Tỷ lệ thắng'].map(label => <th key={label} className="text-right">{label}</th>)}
            </tr></thead>
            <tbody>{ranked.map(row => <tr key={row.heroId}>
              <td><button type="button" className="min-w-24 text-left font-semibold hover:underline" onClick={() => setSelectedId(row.heroId)}>{row.heroName}</button></td>
              <td>{className(row.classCode)}</td><td>{matchLabel('faction', row.factionCode)}</td>
              {[row.picks, row.matches, row.wins, row.draws, row.losses].map((value, index) => <td key={index} className="text-right tabular-nums">{formatNumber(value)}</td>)}
              <td className="text-right tabular-nums">{formatPercent(row.pickRate)}</td>
              <td className="text-right tabular-nums">{formatPercent(row.winRate)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {selected && <Drawer open title={selected.heroName}
        subtitle={`${className(selected.classCode)} · ${matchLabel('faction', selected.factionCode)}`}
        onClose={() => setSelectedId(null)}>
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Lượt chọn', formatNumber(selected.picks)], ['Số trận', formatNumber(selected.matches)],
              ['Tỷ lệ chọn', formatPercent(selected.pickRate)], ['Tỷ lệ thắng', formatPercent(selected.winRate)]
            ].map(([label, value]) => <div key={label} className="rounded-md border border-border bg-surface-2 p-3">
              <dt className="text-xs text-ink-muted">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
            </div>)}
          </dl>
          <section aria-label="Kết quả thi đấu">
            <OutcomeBars rows={[{ ...selected, key: selected.heroId, label: 'Kết quả ghi nhận' }]} group="Tướng" view="chart" />
          </section>
        </div>
      </Drawer>}
    </Card>
  );
}
