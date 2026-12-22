// Vai trò file: Màn Nhật ký thao tác — đọc admin_audit_log theo cursor, lọc theo action / loại đối tượng /
// định danh đối tượng / người thực hiện / khoảng thời gian.

import { useCallback, useState } from 'react';
import { Filter, RefreshCw, ScrollText, Search } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { usePagedResource } from '../lib/useResource';
import type { AdminAuditDto, AdminAuditPageDto } from '../lib/types';
import { vietnamDateTimeIso, formatDateTime, formatNumber } from '../lib/format';
import { auditActionOptions, auditEntities, auditGroups, auditPresentation, shortAuditId, type AuditGroup } from '../lib/auditPresentation';
import { useAuth } from '../auth/AuthContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Drawer } from '../components/ui/Drawer';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { JsonViewer } from '../components/ui/JsonViewer';

interface Filters {
  group: AuditGroup | '';
  action: string;
  entityType: string;
  entityId: string;
  actorUserId: string;
  from: string;
  to: string;
}

// Chấp nhận cả tên hiển thị trong danh sách gợi ý lẫn mã được dán từ dữ liệu gốc.
function auditCode(options: [string, string][], input: string) {
  const text = input.trim();
  return options.find(([, label]) => label === text)?.[0] ?? text;
}

const emptyFilters: Filters = { group: '', action: '', entityType: '', entityId: '', actorUserId: '', from: '', to: '' };

export function AuditPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [selected, setSelected] = useState<AdminAuditDto | null>(null);
  const selectedDetails = selected ? auditPresentation(selected) : null;

  const load = useCallback(
    (cursor: string | null, signal: AbortSignal) =>
      api.get<AdminAuditPageDto>(
        `/admin/audit${buildQuery({
          group: applied.group,
          action: auditCode(auditActionOptions(''), applied.action),
          entityType: auditCode(Object.entries(auditEntities), applied.entityType),
          entityId: applied.entityId,
          actorUserId: applied.actorUserId,
          from: applied.from ? vietnamDateTimeIso(applied.from) : undefined,
          to: applied.to ? vietnamDateTimeIso(applied.to) : undefined,
          cursor: cursor ?? undefined,
          limit: 25
        })}`,
        signal
      ),
    [applied]
  );

  const audit = usePagedResource(load, [applied]);

  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex items-center gap-2">
            <ScrollText size={18} className="text-gold-500" />
            Nhật ký thao tác quản trị
          </span>
        }
        description="Chọn nhóm thao tác hoặc khoảng thời gian rồi bấm “Áp dụng bộ lọc”. Mở “Xem chi tiết” để biết ai đã sửa, lý do và nội dung trước và sau khi sửa."
        actions={
          <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={audit.reload}>
            Làm mới
          </Button>
        }
      >
        <form
          className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          onSubmit={event => {
            event.preventDefault();
            setApplied(filters);
          }}
        >
          <div>
            <label className="field-label" htmlFor="audit-group">Nhóm thao tác</label>
            <select id="audit-group" className="input" value={filters.group}
              onChange={event => setFilters(current => ({ ...current, group: event.target.value as Filters['group'], action: '' }))}>
              <option value="">Tất cả nhóm</option>
              {Object.entries(auditGroups).map(([group, label]) => <option key={group} value={group}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="audit-action">
              Thao tác
            </label>
            {filters.group ? (
              <select id="audit-action" className="input" value={filters.action}
                onChange={event => setFilters(current => ({ ...current, action: event.target.value }))}>
                <option value="">Tất cả thao tác trong nhóm</option>
                {auditActionOptions(filters.group).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            ) : <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                id="audit-action"
                className="input pl-8"
                placeholder="Chọn thao tác hoặc dán mã"
                list="audit-actions"
                value={filters.action}
                onChange={event => setFilters(current => ({ ...current, action: event.target.value }))}
              />
              <datalist id="audit-actions">
                {auditActionOptions('').map(([code, name]) => <option key={code} value={name} />)}
              </datalist>
            </div>}
          </div>
          <div>
            <label className="field-label" htmlFor="audit-entity-type">
              Loại mục đã thay đổi
            </label>
            <input
              id="audit-entity-type"
              className="input"
              placeholder="Chọn loại mục hoặc dán mã"
              list="audit-entities"
              value={filters.entityType}
              onChange={event => setFilters(current => ({ ...current, entityType: event.target.value }))}
            />
            <datalist id="audit-entities">
              {Object.entries(auditEntities).map(([code, name]) => <option key={code} value={name} />)}
            </datalist>
          </div>
          <div>
            <label className="field-label" htmlFor="audit-entity-id">
              Mã mục đã thay đổi
            </label>
            <input
              id="audit-entity-id"
              className="input font-mono text-xs"
              placeholder="Dán mã đầy đủ, không dùng mã rút gọn"
              value={filters.entityId}
              onChange={event => setFilters(current => ({ ...current, entityId: event.target.value }))}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="audit-actor">
              Mã tài khoản quản trị đã thao tác
            </label>
            <input
              id="audit-actor"
              className="input font-mono text-xs"
              placeholder="Dán mã đầy đủ, không dùng mã rút gọn"
              value={filters.actorUserId}
              onChange={event => setFilters(current => ({ ...current, actorUserId: event.target.value }))}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="audit-from">
              Từ (giờ Việt Nam)
            </label>
            <input
              id="audit-from"
              type="datetime-local"
              className="input"
              value={filters.from}
              onChange={event => setFilters(current => ({ ...current, from: event.target.value }))}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="audit-to">
              Đến (giờ Việt Nam)
            </label>
            <input
              id="audit-to"
              type="datetime-local"
              className="input"
              value={filters.to}
              onChange={event => setFilters(current => ({ ...current, to: event.target.value }))}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" icon={<Filter size={15} />} className="flex-1">
              Áp dụng bộ lọc
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFilters(emptyFilters);
                setApplied(emptyFilters);
              }}
            >
              Đặt lại
            </Button>
          </div>
        </form>

        {audit.error ? (
          <ErrorState error={audit.error} onRetry={audit.reload} />
        ) : audit.loading ? (
          <TableSkeleton rows={8} columns={6} />
        ) : audit.items.length === 0 ? (
          <EmptyState title="Không có bản ghi nhật ký khớp bộ lọc" />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Thời điểm</th>
                    <th scope="col">Người thực hiện</th>
                    <th scope="col">Thao tác</th>
                    <th scope="col">Mục đã thay đổi</th>
                    <th scope="col">Nội dung thay đổi</th>
                    <th scope="col" className="text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.items.map(row => {
                    const details = auditPresentation(row);
                    const preview = details.changes.slice(0, 2);
                    return (
                      <tr key={row.id}>
                        <td className="whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                        <td>
                          {user?.userId === row.actorUserId && <p className="font-medium">{user.displayName}</p>}
                          <span title={row.actorUserId} className="font-mono text-xs text-ink-muted">{shortAuditId(row.actorUserId)}</span>
                        </td>
                        <td className="min-w-36 font-semibold">{details.action}</td>
                        <td className="min-w-32">
                          <p>{details.target ?? details.entity}</p>
                          <p title={row.entityId} className="font-mono text-xs text-ink-muted">{shortAuditId(row.entityId)}</p>
                        </td>
                        <td className="min-w-52">
                          {preview.length > 0 ? preview.map(change => (
                            <p key={change.key} className="max-w-64 truncate">
                              <span className="text-ink-muted">{change.label}: </span>
                              {change.before !== null && change.after !== null
                                ? `${change.before} → ${change.after}`
                                : change.after ?? change.before}
                            </p>
                          )) : <span className="text-ink-muted">{row.reason ? 'Có lý do kèm theo' : 'Không có dữ liệu thay đổi'}</span>}
                          {details.changes.length > preview.length && (
                            <p className="text-xs text-ink-muted">+{formatNumber(details.changes.length - preview.length)} mục</p>
                          )}
                        </td>
                        <td className="text-right">
                          <Button variant="ghost" className="whitespace-nowrap" onClick={() => setSelected(row)}>
                            Xem chi tiết
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {audit.nextCursor && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={audit.loadMore} loading={audit.loadingMore}>
                  Tải thêm
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
      {selected && selectedDetails && (
        <Drawer
          open
          title={selectedDetails.action}
          subtitle={formatDateTime(selected.createdAt)}
          onClose={() => setSelected(null)}
        >
          <div className="space-y-6">
            <dl className="grid gap-4 rounded-lg border border-border bg-surface-2 p-4 sm:grid-cols-2">
              <div>
                <dt className="field-label">Người thực hiện</dt>
                {user?.userId === selected.actorUserId && <dd>{user.displayName}</dd>}
                <dd className="break-all font-mono text-xs">{selected.actorUserId}</dd>
              </div>
              <div>
                <dt className="field-label">Đối tượng</dt>
                <dd>{selectedDetails.target ? `${selectedDetails.entity} · ${selectedDetails.target}` : selectedDetails.entity}</dd>
                <dd className="break-all font-mono text-xs">{selected.entityId}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="field-label">Lý do thao tác</dt>
                <dd className="break-words whitespace-pre-wrap">{selected.reason || 'Không ghi nhận lý do'}</dd>
              </div>
            </dl>
            <section aria-labelledby="audit-change-heading">
              <h3 id="audit-change-heading" className="mb-2 font-semibold">Chi tiết thay đổi</h3>
              {selectedDetails.changes.length > 0 ? (
                <div className="table-scroll">
                  <table className="data-table table-fixed">
                    <thead><tr><th scope="col">Thông tin</th><th scope="col">Trước thay đổi</th><th scope="col">Sau thay đổi</th></tr></thead>
                    <tbody>
                      {selectedDetails.changes.map(change => (
                        <tr key={change.key}>
                          <td className="break-words font-medium">{change.label}</td>
                          <td className="break-words whitespace-pre-wrap text-ink-muted">{change.before ?? '—'}</td>
                          <td className="break-words whitespace-pre-wrap">{change.after ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="text-sm text-ink-muted">Thao tác này không ghi lại giá trị trước và sau khi thay đổi.</p>}
            </section>
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer font-medium">Dữ liệu gốc để kiểm tra lỗi</summary>
              <dl className="my-3 grid gap-2 text-xs">
                <div><dt className="field-label">Mã thao tác</dt><dd className="break-all font-mono">{selected.action}</dd></div>
                <div><dt className="field-label">Mã loại mục</dt><dd className="break-all font-mono">{selected.entityType}</dd></div>
              </dl>
              <div className="grid gap-2">
                <JsonViewer value={selected.beforeData} label="Dữ liệu trước thay đổi" defaultOpen={false} />
                <JsonViewer value={selected.afterData} label="Dữ liệu sau thay đổi" defaultOpen={false} />
              </div>
            </details>
          </div>
        </Drawer>
      )}
    </div>
  );
}
