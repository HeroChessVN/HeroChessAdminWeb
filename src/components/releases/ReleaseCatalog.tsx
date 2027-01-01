import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorState } from '../ui/ErrorState';
import { BalanceTable } from './BalanceTable';
import { spWarnings } from '../../lib/releaseBalance';
import type { Release } from '../../lib/releaseEditor';
import type { useReleaseBalance } from '../../lib/useReleaseBalance';

type Resource = ReturnType<typeof useReleaseBalance>;
type Props = { resource: Resource; active?: Release['release'] | null; row: Release };
export function PreviewBalance({ resource, active, row }: Props) {
  if (resource.error) return <ErrorState error={resource.error} onRetry={resource.reload} />;
  if (!resource.data) return <p role="status">Đang kiểm tra dữ liệu đã lưu…</p>;
  return (
    <BalanceTable
      rows={resource.data.rows}
      active={active?.version}
      selected={row.release.version}
      catalog={false}
      preview
    />
  );
}
export function ReleaseCatalog({
  resource,
  active,
  row,
  locked,
  busy,
  canReadCatalog,
  unsaved,
  onImport
}: Props & { locked: boolean; busy: boolean; unsaved: boolean; canReadCatalog: boolean; onImport: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const draft = row.status === 'draft';
  const { data } = resource;
  const warnings = data?.selected ? spWarnings(data.selected, data.catalog) : [];
  const historical = !draft && row.release.id !== active?.id;
  const importDisabled = locked || !data?.selected;
  return (
    <>
      <Card
        title="Danh mục trong phiên bản"
        description={
          draft
            ? 'Nhập danh mục để thay thế toàn bộ tướng, nội tại và kỹ năng trong nháp. Luật đang chạy không thay đổi cho đến khi phát hành.'
            : 'Chọn bản nháp để nhập danh mục mới.'
        }
        actions={
          <>
            <Button disabled={resource.loading || busy} onClick={resource.reload}>
              Làm mới
            </Button>
            {draft && (
              <Button variant="primary" disabled={importDisabled} onClick={() => setConfirm(true)}>
                Sao chép danh mục hiện tại vào bản nháp
              </Button>
            )}
          </>
        }
      >
        {unsaved ? (
          <p className="text-sm text-warn">
            Bảng dưới đây dùng dữ liệu đã lưu. Lưu hoặc hủy thay đổi trước khi nhập danh mục.
          </p>
        ) : canReadCatalog ? (
          <div className="flex flex-wrap gap-4 text-sm underline">
            <Link to="/skills">Quản lý kỹ năng</Link>
            <Link to="/heroes">Quản lý tướng và nội tại</Link>
          </div>
        ) : (
          <p className="text-sm text-ink-muted">
            Cần quyền quản lý tướng để xem cột danh mục. Bạn vẫn có thể xem dữ liệu các phiên bản luật.
          </p>
        )}
        {draft && warnings.length > 0 && (
          <p className="mt-3 rounded-lg bg-warn-bg p-3 text-sm text-warn">
            {warnings.length} tướng cần kiểm tra SP trước khi nhập. Điểm chỉnh riêng có thể bị ghi đè.
          </p>
        )}
        {data?.selected && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-semibold">Nâng cao · JSON</summary>
            <pre className="mt-3 max-h-80 overflow-auto text-xs">{JSON.stringify(data.selected, null, 2)}</pre>
          </details>
        )}
      </Card>
      {resource.error != null ? (
        <ErrorState error={resource.error} onRetry={resource.reload} />
      ) : !data ? (
        <p role="status">Đang tải dữ liệu đối chiếu…</p>
      ) : (
        <BalanceTable
          rows={data.rows}
          active={active?.version}
          selected={draft || historical ? row.release.version : undefined}
          historical={historical}
          catalog={!!data.catalog}
        />
      )}
      <ConfirmDialog
        open={confirm}
        form
        title={'Thay thế toàn bộ danh mục của ' + row.release.version + '?'}
        confirmLabel="Thay thế danh mục"
        description="Thao tác này thay toàn bộ danh mục trong nháp, không chỉ mục vừa sửa. Các điểm đội hình đã chỉnh riêng sẽ bị thay thế."
        loading={busy}
        confirmDisabled={importDisabled}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          if (!importDisabled) {
            setConfirm(false);
            onImport();
          }
        }}
      >
        {!canReadCatalog && (
          <p className="text-danger">
            Bạn không có quyền xem danh mục nguồn. Chưa thể kiểm tra đầy đủ các thay đổi.
          </p>
        )}
        {data?.catalog && (
          <p className="text-sm">
            {data.rows.filter((r) => r.needsImport).length} mục khác danh mục hiện tại. Tướng đã tắt hoặc thiếu mô
            hình không được nhập.
          </p>
        )}
        {warnings.length > 0 && (
          <>
            <h3 className="mt-3 font-semibold">Điểm đội hình cần kiểm tra</h3>
            <ul className="divide-y divide-border text-sm">
              {warnings.map((w, i) => (
                <li className="py-2" key={i}>
                  {w.name} · {w.from} SP → {w.to}
                  {w.changed && <span className="text-warn"> · SP chỉnh riêng</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-3 text-xs text-ink-muted">
          Số liệu đối chiếu tại lần tải gần nhất. Máy chủ có thể chuẩn hóa dữ liệu cũ khi nhập. Kiểm tra lại bản
          nháp sau khi nhập.
        </p>
      </ConfirmDialog>
    </>
  );
}
