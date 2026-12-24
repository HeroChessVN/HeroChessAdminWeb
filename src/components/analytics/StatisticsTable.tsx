import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, RotateCcw } from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { formatNumber } from '../../lib/format';
import { compareValues, searchText } from '../../lib/statisticsTable';
import { Pager } from './StatisticsUI';

type Column<T> = [label: string, read: (row: T) => string | number | null];

export function StatisticsTable<T>({ scope, title, rows, columns, search, minimum, children, chart }: {
  scope: string;
  title: string;
  rows: T[];
  columns: Column<T>[];
  search: (row: T) => string;
  minimum: [string, (row: T) => number];
  children: (row: T) => ReactNode;
  chart?: (rows: T[]) => ReactNode;
}) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const prefix = 'table.' + scope + '.';
  const pageKey = scope === 'heroes' ? 'page' : prefix + 'page';
  const term = params.get(prefix + 'q') ?? '';
  const min = params.get(prefix + 'min') ?? '';
  const sort = Number(params.get(prefix + 'sort')) || 0;
  const column = columns[Math.abs(sort) - 1];
  const needle = searchText(term);
  const filtered = rows.filter(row => (!needle || searchText(search(row)).includes(needle)) &&
    minimum[1](row) >= (Number(min) || 0));
  if (column) filtered.sort((a, b) => compareValues(column[1](a), column[1](b), sort < 0));
  const pages = Math.ceil(filtered.length / 10);
  const page = Math.min(pages || 1, Math.max(1, Math.floor(Number(params.get(pageKey)) || 1)));
  const visible = filtered.slice((page - 1) * 10, page * 10);

  function change(field: string, value = '') {
    const q = new URLSearchParams(params);
    q.delete(pageKey);
    if (field === 'reset') {
      for (const key of ['q', 'min', 'sort']) q.delete(prefix + key);
    } else {
      const key = field === 'page' ? pageKey : prefix + field;
      if (value) q.set(key, value);
      else q.delete(key);
    }
    setParams(q, { replace: field !== 'page', state: location.state });
  }
  function toggle(index: number) {
    const id = index + 1;
    change('sort', String(Math.abs(sort) === id ? -sort : index === 0 ? id : -id));
  }
  const Direction = sort < 0 ? ArrowDown : ArrowUp;
  const field = 'grid min-w-0 gap-1 text-sm font-semibold';
  return <section aria-label={title} className="min-w-0 space-y-3">
    <div className="grid items-end gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-2 xl:grid-cols-[minmax(10rem,1fr)_auto_minmax(0,1.5fr)_auto]">
      <label className={field}>Tìm trong bảng
        <input type="search" className="input w-full min-w-0 bg-panel font-normal" value={term}
          placeholder={scope === 'players' ? 'Tên hoặc mã người chơi' : title}
          onChange={e => change('q', e.target.value)} />
      </label>
      <label className={field}>{minimum[0]}
        <input className="input w-full bg-panel font-normal xl:w-40" inputMode="numeric" placeholder="0"
          value={min} onChange={e => { if (/^\d*$/.test(e.target.value)) change('min', e.target.value); }} />
      </label>
      <div className="flex min-w-0 items-end gap-1">
        <label className={field + ' grow'}>Sắp xếp theo
          <select className="input w-full bg-panel font-normal" value={column ? Math.abs(sort) : 0}
            onChange={e => {
              const id = Number(e.target.value);
              change('sort', id ? String(id === 1 ? id : -id) : '');
            }}>
            <option value={0}>Thứ tự ban đầu</option>
            {columns.map(([label], i) => <option value={i + 1} key={label}>{label}</option>)}
          </select>
        </label>
        {column && <button type="button" style={{ width: 'auto' }} className="input flex shrink-0 items-center gap-1 bg-panel text-sm"
          onClick={() => change('sort', String(-sort))} aria-label={sort < 0 ? 'Đổi sang tăng dần' : 'Đổi sang giảm dần'}>
          <Direction size={15}/>{sort < 0 ? 'Giảm' : 'Tăng'}</button>}
      </div>
      <button type="button" className="inline-flex items-center justify-center gap-1 py-2 text-sm font-bold text-gold-500 hover:underline"
        onClick={() => change('reset')}><RotateCcw size={15}/>Đặt lại bảng</button>
    </div>
    <p role="status" className="text-xs text-ink-muted">{formatNumber(filtered.length)} / {formatNumber(rows.length)} kết quả
      {!chart && ' · Bấm tiêu đề cột để sắp xếp, bấm lần nữa để đảo thứ tự.'}</p>
    {!visible.length ? <p className="py-3 text-sm">Không có kết quả phù hợp. Hãy đổi bộ lọc hoặc chọn “Đặt lại bảng”.</p> :
      chart ? chart(visible) : <div className="table-scroll"><table className="data-table" aria-label={title}>
        <thead><tr>{columns.map(([label], index) => {
          const active = Math.abs(sort) === index + 1;
          const Icon = active ? Direction : ArrowUpDown;
          return <th key={label} scope="col" aria-sort={active ? sort < 0 ? 'descending' : 'ascending' : undefined}>
            <button type="button" onClick={() => toggle(index)}
              className={'flex w-full items-center gap-1 uppercase hover:underline ' + (index ? 'justify-end ' : '') + (active ? 'text-gold-500' : '')}>
              {label}<Icon size={14} aria-hidden />
            </button>
          </th>;
        })}</tr></thead>
        <tbody>{visible.map(children)}</tbody>
      </table></div>}
    <Pager page={page} pages={pages} go={p => change('page', String(p))} />
  </section>;
}
