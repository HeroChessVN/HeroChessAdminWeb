import { sampleLabel } from '../../lib/trends';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatNumber, formatPercent } from '../../lib/format';
import { EmptyState } from '../ui/EmptyState';

export interface OutcomeRow {
  key: string;
  href?: string;
  historySource?: string;
  label: string;
  wins: number;
  draws: number;
  losses: number;
  matches: number;
  winRate: number | null;
}

export function OutcomeBars({ rows, group, labels = ['Thắng', 'Hòa', 'Thua'], view }: {
  rows: OutcomeRow[];
  group: string;
  labels?: readonly [string, string, string];
  view: 'chart' | 'table';
}) {
  if (!rows.length) return <EmptyState title="Chưa có kết quả trong khoảng thời gian này" />;
  if (view === 'table') return (
    <div className="table-scroll">
      <table className="data-table">
        <thead><tr><th>{group}</th><th className="text-right">Số trận</th>
          {labels.map(label => <th key={label} className="text-right">{label}</th>)}
          <th className="text-right">Tỷ lệ {labels[0].toLocaleLowerCase('vi')}</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.key}>
          <th scope="row">{row.href ? <Link to={row.href} className="text-gold-500 hover:underline"
            state={{ previousHistory: { name: row.historySource ?? 'Phe và kỹ năng', steps: 1, visit: row.href } }}>{row.label}</Link> : row.label}</th>
          {[row.matches, row.wins, row.draws, row.losses].map((value, index) => (
            <td key={index} className="text-right tabular-nums">{formatNumber(value)}</td>
          ))}
          <td className="text-right tabular-nums">{formatPercent(row.winRate)}<small className="block text-ink-muted">{sampleLabel(row.matches)}</small></td>
        </tr>)}</tbody>
      </table>
    </div>
  );

  const colors = ['bg-[#168064]', 'bg-[#aea79c]', 'bg-[#cd5943]'];
  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        {labels.map((label, index) => <li key={label} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-sm ${colors[index]}`} aria-hidden />{label}
        </li>)}
      </ul>
      <ul className="space-y-3">{rows.map(row => {
        const counts = [row.wins, row.draws, row.losses];
        const total = counts.reduce((sum, count) => sum + count, 0);
        return <li key={row.key} className="relative">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
            {row.href ? <Link to={row.href} state={{ previousHistory: { name: row.historySource ?? 'Phe và kỹ năng', steps: 1, visit: row.href } }}
              className="inline-flex items-center gap-2 font-bold text-gold-500 after:absolute after:inset-0 hover:underline">
              {row.label}<ArrowRight size={15} aria-hidden />
            </Link> : <span className="font-medium">{row.label}</span>}
            <span className="text-xs tabular-nums text-ink-muted"><strong className="text-ink">{formatPercent(row.winRate)} thắng</strong> · {formatNumber(row.matches)} {row.href && !row.historySource ? 'đội hình' : 'trận'} · {sampleLabel(row.matches)}</span>
          </div>
          <div className="flex h-4 overflow-hidden rounded-md bg-surface-2" aria-hidden>
            {counts.map((count, index) => count > 0 && (
              <span key={labels[index]} className={colors[index]} style={{ width: `${count / total * 100}%` }} />
            ))}
          </div>
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums text-ink-muted">
            {counts.map((count, index) => <span key={labels[index]}>{labels[index]} {formatNumber(count)}</span>)}
          </p>
        </li>;
      })}</ul>
    </div>
  );
}
