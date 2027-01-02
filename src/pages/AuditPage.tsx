import { Link, useSearchParams } from 'react-router-dom';
import { Lookup } from '../components/ui/Lookup';
import { dateRange, lookupKey, type LookupItem } from '../lib/adminOperations';
import { hasPermission, PERMISSION_ADMIN, PERMISSION_HERO, PERMISSION_RULESET } from '../lib/permissions';
import { useResource } from '../lib/useResource';
import { useToast } from '../components/ui/Toast';
import type { AdminAccountPageDto } from '../lib/types';
import type { Release } from '../lib/releaseEditor';
// Vai trò file: Màn Nhật ký thao tác — đọc admin_audit_log theo cursor, lọc theo action / loại đối tượng /
// định danh đối tượng / người thực hiện / khoảng thời gian.

import { useCallback, useMemo, useState } from 'react';
import { Copy } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { useAppliedFilters, usePagedResource } from '../lib/useResource';
import type { AdminAuditDto, AdminAuditPageDto } from '../lib/types';
import { vietnamDateTimeIso, formatDateTime, formatNumber } from '../lib/format';
import {
  auditActionOptions,
  auditEntities,
  auditGroups,
  auditPresentation,
  shortAuditId,
  type AuditGroup
} from '../lib/auditPresentation';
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

const emptyFilters: Filters = {
  group: '',
  action: '',
  entityType: '',
  entityId: '',
  actorUserId: '',
  from: '',
  to: ''
};

export function AuditPage() {
  const { user, permissions } = useAuth();
  const { notify } = useToast();
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => ({
    ...emptyFilters,
    actorUserId: params.get('actor') ?? '',
    entityType: params.get('type') ?? '',
    entityId: params.get('id') ?? ''
  }));
  const [period, setPeriod] = useState(0);
  const canAccounts = hasPermission(permissions, PERMISSION_ADMIN);
  const canHeroes = hasPermission(permissions, PERMISSION_HERO);
  const canRules = hasPermission(permissions, PERMISSION_RULESET);
  const directory = useResource(
    async (signal) => {
      const sources: Promise<LookupItem[]>[] = [];
      if (canAccounts)
        sources.push(
          api
            .get<AdminAccountPageDto>('/admin/accounts', signal)
            .then((data) =>
              data.items.map((a) => ({
                type: 'admin',
                id: a.id,
                name: a.displayName,
                hint: a.email ?? shortAuditId(a.id)
              }))
            )
        );
      if (canHeroes) {
        type Named = { id: string; name: string; code?: string };
        type Workshop = { heroes: Named[]; characters: Named[]; traits: Named[] };
        const items = (type: string, rows: Named[]) =>
          rows.map((r) => ({
            id: r.id,
            name: r.name,
            type,
            hint: auditEntities[type] + ' · ' + (r.code || shortAuditId(r.id))
          }));
        sources.push(
          api
            .get<Workshop>('/admin/hero-workshop', signal)
            .then((d) => [
              ...items('hero', d.heroes),
              ...items('hero_trait', d.traits),
              ...items('historical_character', d.characters)
            ])
        );
        sources.push(api.get<Named[]>('/admin/skills', signal).then((skills) => items('team_skill', skills)));
      }
      if (canRules)
        sources.push(
          api
            .get<Release[]>('/admin/game-releases', signal)
            .then((rows) =>
              rows.map(({ release }) => ({
                id: release.id,
                type: 'game_release',
                name: release.version,
                hint: 'Phiên bản luật'
              }))
            )
        );
      const results = await Promise.allSettled(sources);
      return {
        items: results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
        partial: results.some((r) => r.status === 'rejected')
      };
    },
    [canAccounts, canHeroes, canRules]
  );
  const items = directory.data?.items ?? [];
  const names = new Map(items.map((item) => [lookupKey(item.type, item.id), item]));
  const find = (type: string, id: string) => names.get(lookupKey(type, id));
  const actor = (id: string) =>
    find('admin', id)?.name ?? (id === user?.userId ? user.displayName : shortAuditId(id));
  const target = (row: AdminAuditDto) => find(row.entityType, row.entityId);
  function destination(row: AdminAuditDto) {
    const item = target(row);
    if (!item) return null;
    if (item.type === 'hero') return '/heroes?hero=' + encodeURIComponent(item.id);
    if (item.type === 'team_skill') return '/skills?query=' + encodeURIComponent(item.name);
    if (item.type === 'admin') return '/admin?account=' + encodeURIComponent(item.id);
    if (item.type === 'game_release') return '/game-releases?version=' + encodeURIComponent(item.id);
    if (item.type === 'hero_trait' || item.type === 'historical_character')
      return '/heroes?section=' + item.type + '&query=' + encodeURIComponent(item.name);
    return null;
  }
  async function copy(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      notify('Đã sao chép mã.');
    } catch {
      notify('Không sao chép được. Chọn mã rồi sao chép thủ công.', 'danger');
    }
  }
  const invalidRange = !!(filters.from && filters.to && filters.from > filters.to);
  const invalidActor = !!filters.actorUserId.trim() && !uuidPattern.test(filters.actorUserId.trim());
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
      if (
        (applied.from && applied.to && applied.from > applied.to) ||
        (actorUserId && !uuidPattern.test(actorUserId))
      )
        return { items: [], nextCursor: null };
      return api.get<AdminAuditPageDto>(
        `/admin/audit${buildQuery({
          group: applied.group,
          action: applied.action,
          entityType: applied.entityType,
          entityId: applied.entityId.trim(),
          actorUserId,
          from: applied.from ? vietnamDateTimeIso(applied.from) : undefined,
          to: applied.to
            ? vietnamDateTimeIso(applied.to.length === 16 ? applied.to + ':59.999' : applied.to)
            : undefined,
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
            <select
              aria-label="Nhóm thao tác"
              className="input"
              value={filters.group}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  group: event.target.value as Filters['group'],
                  action: ''
                }))
              }
            >
              <option value="">Nhóm</option>
              {Object.entries(auditGroups).map(([group, label]) => (
                <option key={group} value={group}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Thao tác"
              className="input"
              value={filters.action}
              onChange={(event) => setFilters((current) => ({ ...current, action: event.target.value }))}
            >
              <option value="">Thao tác</option>
              {auditActionOptions(filters.group).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Loại mục đã thay đổi"
              className="input"
              value={filters.entityType}
              onChange={(event) =>
                setFilters((current) => ({ ...current, entityType: event.target.value, entityId: '' }))
              }
            >
              <option value="">Loại mục</option>
              {Object.entries(auditEntities).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </>
        }
        actions={
          <Button
            aria-expanded={moreOpen}
            aria-controls="audit-more"
            className={moreActive ? 'border-gold-500 bg-gold-500/10 text-gold-500' : ''}
            onClick={() => setMoreOpen((value) => !value)}
          >
            Lọc thêm
          </Button>
        }
      >
        <div className="relative mb-4 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_12rem_auto]">
          {canAccounts && (
            <Lookup
              label="Người thực hiện"
              placeholder="Tên hoặc email quản trị viên"
              items={items.filter((x) => x.type === 'admin')}
              value={
                filters.actorUserId
                  ? (find('admin', filters.actorUserId) ?? {
                      id: filters.actorUserId,
                      type: 'admin',
                      name: actor(filters.actorUserId)
                    })
                  : undefined
              }
              onChoose={(x) => setFilters((f) => ({ ...f, actorUserId: x?.id ?? '' }))}
            />
          )}
          {(canHeroes || canAccounts || canRules) && (
            <Lookup
              label="Đối tượng"
              placeholder="Tìm theo tên hoặc mã"
              items={items.filter((x) => !filters.entityType || x.type === filters.entityType)}
              value={
                filters.entityId
                  ? (find(filters.entityType, filters.entityId) ?? {
                      id: filters.entityId,
                      type: filters.entityType,
                      name: shortAuditId(filters.entityId)
                    })
                  : undefined
              }
              onChoose={(x) => setFilters((f) => ({ ...f, entityId: x?.id ?? '', entityType: x?.type ?? '' }))}
            />
          )}
          <label className="field-label">
            Thời gian
            <select
              className="input"
              aria-label="Thời gian"
              value={period}
              onChange={(e) => {
                const days = Number(e.target.value);
                setPeriod(days);
                if (days < 0) setMoreOpen(true);
                else setFilters((f) => ({ ...f, ...dateRange(days) }));
              }}
            >
              <option value={0}>Tất cả thời gian</option>
              <option value={1}>Hôm nay</option>
              <option value={7}>7 ngày gần nhất</option>
              <option value={30}>30 ngày gần nhất</option>
              <option value={-1}>Tùy chỉnh</option>
            </select>
          </label>
          <Button
            variant="ghost"
            onClick={() => {
              setFilters(emptyFilters);
              setParams({}, { replace: true });
              setPeriod(0);
              setMoreOpen(false);
            }}
          >
            Xóa bộ lọc
          </Button>
        </div>
        {directory.data?.partial && (
          <p className="mb-3 text-sm text-warn">
            Chưa tải đủ tên trong danh mục.{' '}
            <button className="underline" onClick={directory.reload}>
              Tải lại danh mục
            </button>
          </p>
        )}
        {moreOpen && (
          <div id="audit-more" className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="field-label" htmlFor="audit-from">
                Từ (giờ Việt Nam)
              </label>
              <input
                id="audit-from"
                type="datetime-local"
                className="input"
                value={filters.from}
                onChange={(event) => {
                  setPeriod(-1);
                  setFilters((current) => ({ ...current, from: event.target.value }));
                }}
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
                onChange={(event) => {
                  setPeriod(-1);
                  setFilters((current) => ({ ...current, to: event.target.value }));
                }}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="audit-entity-id">
                Mã mục đã thay đổi
              </label>
              <input
                id="audit-entity-id"
                className="input font-mono text-xs"
                placeholder="Dán mã đầy đủ"
                value={filters.entityId}
                onChange={(event) => setFilters((current) => ({ ...current, entityId: event.target.value }))}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="audit-actor">
                Mã quản trị viên
              </label>
              <input
                id="audit-actor"
                className="input font-mono text-xs"
                placeholder="Dán mã đầy đủ"
                value={filters.actorUserId}
                onChange={(event) => setFilters((current) => ({ ...current, actorUserId: event.target.value }))}
              />
            </div>
          </div>
        )}

        {invalidRange || invalidActor ? (
          <p role="alert" className="text-sm text-danger">
            {invalidRange
              ? 'Thời điểm bắt đầu phải trước hoặc bằng thời điểm kết thúc.'
              : 'Kiểm tra lại mã quản trị viên trong phần lọc thêm.'}
          </p>
        ) : audit.error ? (
          <ErrorState error={audit.error} onRetry={audit.reload} />
        ) : audit.loading ? (
          <TableSkeleton rows={8} columns={6} />
        ) : audit.items.length === 0 ? (
          <EmptyState title="Không có bản ghi nhật ký khớp bộ lọc" />
        ) : (
          <>
            <div className="table-scroll max-h-[68vh] [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10">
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
                  {audit.items.map((row) => {
                    const details = auditPresentation(row);
                    const preview = details.changes.slice(0, 2);
                    return (
                      <tr key={row.id}>
                        <td className="whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                        <td>
                          <button
                            className="text-left font-medium hover:underline"
                            onClick={() => setFilters((f) => ({ ...f, actorUserId: row.actorUserId }))}
                          >
                            {actor(row.actorUserId)}
                          </button>
                        </td>
                        <td className="min-w-36 font-semibold">{details.action}</td>
                        <td className="min-w-32">
                          {destination(row) ? (
                            <Link className="font-medium underline" to={destination(row)!}>
                              {target(row)?.name}
                            </Link>
                          ) : (
                            <p>{details.target ?? shortAuditId(row.entityId)}</p>
                          )}
                          <p className="text-xs text-ink-muted">{details.entity}</p>
                        </td>
                        <td className="min-w-52">
                          {preview.length > 0 ? (
                            preview.map((change) => (
                              <p key={change.key} className="max-w-64 truncate">
                                <span className="text-ink-muted">{change.label}: </span>
                                {change.before !== null && change.after !== null
                                  ? `${change.before} → ${change.after}`
                                  : (change.after ?? change.before)}
                              </p>
                            ))
                          ) : (
                            <span className="text-ink-muted">
                              {row.reason ? 'Có lý do kèm theo' : 'Không có dữ liệu thay đổi'}
                            </span>
                          )}
                          {details.changes.length > preview.length && (
                            <p className="text-xs text-ink-muted">
                              +{formatNumber(details.changes.length - preview.length)} mục
                            </p>
                          )}
                        </td>
                        <td>
                          <Button
                            variant="ghost"
                            className="-ml-2"
                            title="Xem chi tiết"
                            onClick={() => setSelected(row)}
                          >
                            Chi tiết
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
                <dd>{actor(selected.actorUserId)}</dd>
              </div>
              <div>
                <dt className="field-label">Đối tượng</dt>
                <dd>{target(selected)?.name ?? selectedDetails.target ?? selectedDetails.entity}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="field-label">Lý do thao tác</dt>
                <dd className="break-words whitespace-pre-wrap">{selected.reason || 'Không ghi nhận lý do'}</dd>
              </div>
            </dl>
            <section aria-labelledby="audit-change-heading">
              <h3 id="audit-change-heading" className="mb-2 font-semibold">
                Chi tiết thay đổi
              </h3>
              {selectedDetails.changes.length > 0 ? (
                <div className="table-scroll">
                  <table className="data-table table-fixed">
                    <thead>
                      <tr>
                        <th scope="col">Thông tin</th>
                        <th scope="col">Trước thay đổi</th>
                        <th scope="col">Sau thay đổi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDetails.changes.map((change) => (
                        <tr key={change.key}>
                          <td className="break-words font-medium">{change.label}</td>
                          <td className="break-words whitespace-pre-wrap text-ink-muted">
                            {change.before ?? '—'}
                          </td>
                          <td className="break-words whitespace-pre-wrap">{change.after ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-ink-muted">
                  Thao tác này không ghi lại giá trị trước và sau khi thay đổi.
                </p>
              )}
            </section>
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer font-medium">Dữ liệu gốc để kiểm tra lỗi</summary>
              <dl className="my-3 grid gap-2 text-xs">
                {[
                  ['Mã người thực hiện', selected.actorUserId],
                  ['Mã đối tượng', selected.entityId],
                  ['Mã bản ghi', selected.id]
                ].map(([title, id]) => (
                  <div key={title}>
                    <dt>{title}</dt>
                    <dd className="flex items-center gap-2">
                      <code className="select-all break-all">{id}</code>
                      <Button variant="ghost" icon={<Copy size={14} />} onClick={() => void copy(id!)}>
                        Sao chép
                      </Button>
                    </dd>
                  </div>
                ))}
                <div>
                  <dt className="field-label">Mã thao tác</dt>
                  <dd className="break-all font-mono">{selected.action}</dd>
                </div>
                <div>
                  <dt className="field-label">Mã loại mục</dt>
                  <dd className="break-all font-mono">{selected.entityType}</dd>
                </div>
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
