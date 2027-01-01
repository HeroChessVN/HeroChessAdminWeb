import { useState } from 'react';
import { kinds, type Comparison, type Kind } from '../../lib/releaseBalance';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';

export function SyncBadge({ row }: { row: Comparison }) {
  const tone = row.state === 'Đồng bộ' ? 'ok' : row.state === 'Chờ phát hành' ? 'info' : 'warn';
  return <Badge tone={tone}>{row.state}</Badge>;
}
function fieldNames(row: Comparison, catalog: boolean) {
  const entries = [row.live, row.draft, ...(catalog ? [row.catalog] : [])];
  const keys = [...new Set(entries.flatMap((x) => Object.keys(x?.fields ?? {})))];
  // Luôn giữ số lượt và SP để đọc được ngay cả khi các bản giống nhau.
  return keys.filter(
    (key) =>
      (row.kind === 'trait' && key !== 'Cơ chế') ||
      key === 'SP' ||
      key === 'Tướng' ||
      key === 'Nội tại' ||
      key === 'Số lần sử dụng' ||
      key === 'Hồi chiêu' ||
      entries.some((e) => e?.fields[key]?.endsWith(' lượt')) ||
      new Set(entries.filter(Boolean).map((x) => x?.fields[key])).size > 1 ||
      (key === 'Trạng thái' && row.kind === 'team')
  );
}
function Values({
  entry,
  fields,
  name,
  base
}: {
  base?: Comparison['live'];
  entry: Comparison['live'];
  fields: string[];
  name: string;
}) {
  if (!entry) return <span className="text-ink-muted">Không có</span>;
  return (
    <div className="min-w-32 space-y-1 text-sm tabular-nums">
      {entry.name !== name && <strong>{entry.name}</strong>}
      {entry.blocked && <div className="text-danger">{entry.blocked}</div>}
      {fields.map((k) => {
        const value = entry.fields[k] ?? '—';
        const id = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value);
        return (
          <p key={k} className="whitespace-normal break-words">
            <span className="text-xs text-ink-muted">{k} </span>
            <span
              className={
                base && base.fields[k] !== entry.fields[k]
                  ? 'rounded bg-warn-bg px-1 font-semibold text-warn'
                  : undefined
              }
            >
              {id ? <abbr title={value}>{value.slice(0, 8)}…</abbr> : value}
            </span>
          </p>
        );
      })}
    </div>
  );
}
export function BalanceTable({
  rows,
  active,
  selected,
  catalog,
  preview = false,
  initial = 'team',
  historical = false
}: {
  rows: Comparison[];
  active?: string;
  selected?: string;
  catalog: boolean;
  preview?: boolean;
  initial?: Kind;
  historical?: boolean;
}) {
  const [kind, setKind] = useState<Kind>(initial);
  const [query, setQuery] = useState('');
  const [changes, setChanges] = useState(false);
  const items = rows.filter((row) =>
    preview
      ? row.publishedChange
      : row.kind === kind &&
        (!changes || row.publishedChange || row.needsImport) &&
        row.name.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi').trim())
  );
  const selectedLabel = historical ? 'Đang xem' : 'Bản nháp';
  return (
    <Card
      title={preview ? 'Thay đổi kỹ năng, nội tại và tướng (' + items.length + ')' : 'Đối chiếu danh mục'}
      description={
        preview
          ? 'So sánh dữ liệu đã lưu trong hai phiên bản. Giá bán không thuộc bộ luật.'
          : 'So sánh thông số kỹ năng, nội tại, tướng và điểm đội hình. Giá bán được quản lý riêng.'
      }
    >
      {!preview && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <nav className="page-tabs" aria-label="Nhóm so sánh">
            {(Object.keys(kinds) as Kind[]).map((k) => (
              <button
                type="button"
                key={k}
                className="page-tab"
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(k);
                  setQuery('');
                }}
              >
                {kinds[k]} ({rows.filter((r) => r.kind === k).length})
              </button>
            ))}
          </nav>
          <input
            type="search"
            aria-label="Tìm trong bảng đối chiếu"
            className="input max-w-full sm:max-w-56"
            placeholder="Tìm theo tên"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className="text-sm">
            <input type="checkbox" checked={changes} onChange={(e) => setChanges(e.target.checked)} /> Chỉ hiện
            khác biệt
          </label>
        </div>
      )}
      {!items.length ? (
        <p className="text-sm text-ink-muted">
          {preview ? 'Không có thay đổi trong các thông số đối chiếu.' : 'Không có mục phù hợp.'}
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tên</th>
                <th>
                  Đang áp dụng<div className="normal-case">{active ?? 'Chưa phát hành'}</div>
                </th>
                {selected && (
                  <th>
                    {selectedLabel}
                    <div className="normal-case">{selected}</div>
                  </th>
                )}
                {catalog && <th>Danh mục</th>}
                {catalog && !historical && <th>Trạng thái</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const fields = fieldNames(row, catalog);
                const props = { name: row.name, fields };
                return (
                  <tr key={row.key}>
                    <th scope="row" className="text-left">
                      {row.name}
                      {preview && <div className="text-xs font-normal text-ink-muted">{kinds[row.kind]}</div>}
                    </th>
                    <td>
                      <Values {...props} entry={row.live} />
                    </td>
                    {selected && (
                      <td>
                        <Values {...props} entry={row.draft} base={row.live} />
                      </td>
                    )}
                    {catalog && (
                      <td>
                        <Values {...props} entry={row.catalog} base={row.draft ?? row.live} />
                      </td>
                    )}
                    {catalog && !historical && (
                      <td>
                        <SyncBadge row={row} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
