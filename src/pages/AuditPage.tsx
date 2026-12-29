// Vai trò file: Màn Nhật ký thao tác — đọc admin_audit_log theo cursor, lọc theo action / loại đối tượng /
// định danh đối tượng / người thực hiện / khoảng thời gian.

import { useCallback, useMemo, useState } from 'react';
import { Eye } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { useAppliedFilters, usePagedResource } from '../lib/useResource';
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

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

const emptyFilters: Filters = { group: '', action: '', entityType: '', entityId: '', actorUserId: '', from: '', to: '' };

export function AuditPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [moreOpen, setMoreOpen] = useState(false);
  // Bốn ô nhập tay gộp thành `query` để dùng chung độ trễ khi gõ của các trang khác.
  const typed = [filters.from, filters.to, filters.entityId.trim(), filters.actorUserId.trim()].join('|');
  const moreActive = typed !== '|||';
  const applied = useAppliedFilters(useMemo(() => ({ ...filters, query: typed }), [filters, typed]));
  const [selected, setSelected] = useState<AdminAuditDto | null>(null);
  const selectedDetails = selected ? auditPresentation(selected) : null;

  const load = useCallback(
    async (cursor: string | null, signal: AbortSignal): Promise<AdminAuditPageDto> => {
      const actorUserId = applied.actorUserId.trim();
      // Mã gõ dở không khớp tài khoản nào; gửi lên máy chủ sẽ báo lỗi định dạng.
      if (actorUserId && !uuidPattern.test(actorUserId)) return { items: [], nextCursor: null };
      return api.get<AdminAuditPageDto>(
        `/admin/audit${buildQuery({
          group: applied.group,
          action: applied.action,
          entityType: applied.entityType,
          entityId: applied.entityId.trim(),
          actorUserId,
          from: applied.from ? vietnamDateTimeIso(applied.from) : undefined,
          to: applied.to ? vietnamDateTimeIso(applied.to) : undefined,
          cursor: cursor ?? undefined,
          limit: 25
        })}`,
        signal
      );
    },
    [applied]
  );

  const audit = usePagedResource(load, [applied]);

  return (
    <div className="space-y-5">
      <Card
        title="Danh sách thao tác"
        filters={
          <>
            <select aria-label="Nhóm thao tác" className="input" value={filters.group}
              onChange={event => setFilters(current => ({ ...current, group: event.target.value as Filters['group'], action: '' }))}>
              <option value="">Nhóm</option>
              {Object.entries(auditGroups).map(([group, label]) => <option key={group} value={group}>{label}</option>)}
            </select>
            <select aria-label="Thao tác" className="input" value={filters.action}
              onChange={event => setFilters(current => ({ ...current, action: event.target.value }))}>
              <option value="">Thao tác</option>
              {auditActionOptions(filters.group).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
            <select aria-label="Loại mục đã thay đổi" className="input" value={filters.entityType}
              onChange={event => setFilters(current => ({ ...current, entityType: event.target.value }))}>
              <option value="">Loại mục</option>
              {Object.entries(auditEntities).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </>
        }
        actions={
          <Button aria-expanded={moreOpen} aria-controls="audit-more"
            className={moreActive ? 'border-gold-500 bg-gold-500/10 text-gold-500' : ''}
            onClick={() => setMoreOpen(value => !value)}>
            Lọc thêm
          </Button>
        }
      >
        {moreOpen && (
          <div id="audit-more" className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="field-label" htmlFor="audit-from">Từ (giờ Việt Nam)</label>
              <input id="audit-from" type="datetime-local" className="input" value={filters.from}
                onChange={event => setFilters(current => ({ ...current, from: event.target.value }))} />
            </div>
            <div>
              <label className="field-label" htmlFor="audit-to">Đến (giờ Việt Nam)</label>
              <input id="audit-to" type="datetime-local" className="input" value={filters.to}
                onChange={event => setFilters(current => ({ ...current, to: event.target.value }))} />
            </div>
            <div>
              <label className="field-label" htmlFor="audit-entity-id">Mã mục đã thay đổi</label>
              <input id="audit-entity-id" className="input font-mono text-xs" placeholder="Dán mã đầy đủ" value={filters.entityId}
                onChange={event => setFilters(current => ({ ...current, entityId: event.target.value }))} />
            </div>
            <div>
              <label className="field-label" htmlFor="audit-actor">Mã quản trị viên</label>
              <input id="audit-actor" className="input font-mono text-xs" placeholder="Dán mã đầy đủ" value={filters.actorUserId}
                onChange={event => setFilters(current => ({ ...current, actorUserId: event.target.value }))} />
            </div>
          </div>
        )}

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
                    <th scope="col">Chi tiết</th>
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
                        <td>
                          <Button variant="ghost" className="-ml-2" title="Xem chi tiết" icon={<Eye size={16} />} onClick={() => setSelected(row)} />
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
