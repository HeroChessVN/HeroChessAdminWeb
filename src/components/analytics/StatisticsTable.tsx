import type { ReactNode } from 'react';
import { ChevronDown, ChevronsUpDown, ChevronUp, Search } from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { formatNumber } from '../../lib/format';
import { compareValues, searchText } from '../../lib/statisticsTable';
import { EmptyState } from '../ui/EmptyState';
import { Pager } from './StatisticsUI';

// ranked: khi sắp theo cột này, dòng chưa đủ dữ liệu luôn nằm cuối.
type Column<T> = [label: string, read: (row: T) => string | number | null, ranked?: (row: T) => boolean];

export function StatisticsTable<T>({ scope, title, heading, rows, columns, search, minimum, filters, actions, children, chart }: {
  scope: string;
  title: string;
  heading?: string;
  rows: T[];
  columns: Column<T>[];
  // Bỏ trống khi trang đã có ô tìm riêng.
  search?: (row: T) => string;
  minimum: [string, (row: T) => number];
  filters?: ReactNode;
  actions?: ReactNode;
  children: (row: T) => ReactNode;
  chart?: (rows: T[]) => ReactNode;
}) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const prefix = 'table.' + scope + '.';
  const pageKey = scope === 'heroes' ? 'page' : prefix + 'page';
  const term = search && params.get(prefix + 'q') || '';
  const min = search && params.get(prefix + 'min') || '';
  const sort = Number(params.get(prefix + 'sort')) || 0;
  const column = columns[Math.abs(sort) - 1];
  const needle = searchText(term);
  const filtered = rows.filter(row => (!needle || !search || searchText(search(row)).includes(needle)) &&
    minimum[1](row) >= (Number(min) || 0));
  if (column) filtered.sort((a, b) => Number(column[2]?.(b) ?? 0) - Number(column[2]?.(a) ?? 0) ||
    compareValues(column[1](a), column[1](b), sort < 0));
  const pages = Math.ceil(filtered.length / 10);
  const page = Math.min(pages || 1, Math.max(1, Math.floor(Number(params.get(pageKey)) || 1)));
  const visible = filtered.slice((page - 1) * 10, page * 10);

  function change(field: string, value = '') {
    const q = new URLSearchParams(params);
    q.delete(pageKey);
    const key = field === 'page' ? pageKey : prefix + field;
    if (value) q.set(key, value);
    else q.delete(key);
    setParams(q, { replace: field !== 'page', state: location.state });
  }
  function toggle(index: number) {
    const id = index + 1;
    change('sort', sort === id ? String(-id) : sort === -id ? '' : String(id));
  }
  // Vài dòng thì không cần tìm; vẫn hiện nếu đang lọc để bỏ lọc được.
  const searchable = search && (rows.length > 10 || !!term || !!min);
  return <section aria-label={title} className="min-w-0 space-y-3">
    {(heading || searchable || filters || actions) && <div className="list-head">
      <header>
        {heading && <h2 className="text-base font-semibold tracking-tight text-ink">{heading}</h2>}
        {(searchable || filters) && <div role="search" className="list-filters">
          {searchable && <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" aria-hidden />
            <input type="search" className="input pl-8" aria-label={'Tìm ' + title.toLocaleLowerCase('vi')} value={term}
              placeholder={'Tìm ' + title.toLocaleLowerCase('vi')} onChange={e => change('q', e.target.value)} />
          </div>}
          {filters}
          {searchable && <input className="input" inputMode="numeric" aria-label={minimum[0]} placeholder={minimum[0]} title={minimum[0]}
            value={min} onChange={e => { if (/^\d*$/.test(e.target.value)) change('min', e.target.value); }} />}
        </div>}
        {actions && <div className="list-actions">{actions}</div>}
      </header>
    </div>}
    {!visible.length ? <EmptyState title="Không có kết quả phù hợp" description="Hãy thử đổi từ khóa hoặc bộ lọc." /> :
      chart ? chart(visible) : <div className="table-scroll"><table className="data-table" aria-label={title}>
        <thead><tr>{columns.map(([label], index) => {
          const active = Math.abs(sort) === index + 1;
          const Icon = !active ? ChevronsUpDown : sort < 0 ? ChevronDown : ChevronUp;
          return <th key={label} scope="col" aria-sort={active ? sort < 0 ? 'descending' : 'ascending' : undefined}>
            <button type="button" onClick={() => toggle(index)}
              className={'inline-flex items-center gap-1.5 uppercase hover:text-ink ' + (active ? 'text-gold-500' : '')}>
              {label}<Icon size={13} aria-hidden />
            </button>
          </th>;
        })}</tr></thead>
        <tbody>{visible.map(children)}</tbody>
      </table></div>}
    {!!visible.length && (searchable || pages > 1) && <footer className="flex min-h-8 flex-wrap items-center justify-between gap-3">
      <p role="status" className="text-xs text-ink-muted">{formatNumber(filtered.length)} kết quả</p>
      <Pager page={page} pages={pages} go={p => change('page', String(p))} />
    </footer>}
  </section>;
}
