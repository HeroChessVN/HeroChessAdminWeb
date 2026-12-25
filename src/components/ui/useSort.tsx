// Vai trò file: Sắp xếp bảng theo tiêu đề cột: tăng dần, giảm dần, rồi về thứ tự ban đầu.

import { useState } from 'react';
import { ChevronDown, ChevronsUpDown, ChevronUp } from 'lucide-react';
import { compareValues } from '../../lib/statisticsTable';

// Cột không có hàm lấy giá trị thì không sắp xếp được. Hàm trả null để dòng đó luôn nằm cuối.
type Column<T> = [label: string, value?: (row: T) => string | number | null];

export function useSort<T>(rows: T[], columns: Column<T>[]) {
  const [sort, setSort] = useState<{ label: string; descending: boolean } | null>(null);
  const value = columns.find(([label]) => label === sort?.label)?.[1];
  const sorted = sort && value ? [...rows].sort((a, b) => compareValues(value(a), value(b), sort.descending)) : rows;
  const head = columns.map(([label, sortable]) => {
    if (!sortable) return <th key={label} scope="col">{label}</th>;
    const active = sort?.label === label;
    const Icon = !active ? ChevronsUpDown : sort.descending ? ChevronDown : ChevronUp;
    return (
      <th key={label} scope="col" aria-sort={!active ? undefined : sort.descending ? 'descending' : 'ascending'}>
        <button type="button" className={`inline-flex items-center gap-1.5 uppercase hover:text-ink ${active ? 'text-gold-500' : ''}`}
          onClick={() => setSort(!active ? { label, descending: false } : sort.descending ? null : { label, descending: true })}>
          {label}<Icon size={13} aria-hidden />
        </button>
      </th>
    );
  });
  return { sorted, head, active: sort !== null };
}
