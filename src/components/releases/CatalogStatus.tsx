import { createContext, useContext, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { hasPermission, PERMISSION_RULESET } from '../../lib/permissions';
import { api } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import type { Release } from '../../lib/releaseEditor';
import { useReleaseBalance } from '../../lib/useReleaseBalance';
import type { Comparison, Kind } from '../../lib/releaseBalance';
import { BalanceTable, SyncBadge } from './BalanceTable';
import { ErrorState } from '../ui/ErrorState';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

const Status = createContext<{ rows?: Comparison[]; reload: () => void }>({ reload: () => {} });
export const useCatalogStatus = () => useContext(Status);
export function CatalogBadge({ kind, id }: { kind: Kind; id: string }) {
  const row = useCatalogStatus().rows?.find((item) => item.key === kind + ':' + id);
  if (!row) return null;
  const value = (entry: Comparison['live']) =>
    kind === 'hero' ? (entry?.sp != null ? entry.sp + ' SP' : null) : entry?.fields['Hồi chiêu'];
  const live = value(row.live),
    draft = value(row.draft);
  return (
    <div className="mt-1 space-y-1 font-normal">
      <SyncBadge row={row} />
      {(live || draft) && (
        <div className="text-xs text-ink-muted">
          {kind === 'hero' ? '' : 'Hồi chiêu · '}Đang dùng {live ?? '—'}
          {draft ? ' · Nháp ' + draft : ''}
        </div>
      )}
    </div>
  );
}
export function CatalogStatus({ children, kind }: { children: ReactNode; kind: Kind }) {
  const { permissions } = useAuth();
  return hasPermission(permissions, PERMISSION_RULESET) ? (
    <WithRules kind={kind}>{children}</WithRules>
  ) : (
    <>{children}</>
  );
}
function WithRules({ children, kind }: { children: ReactNode; kind: Kind }) {
  const [choice, setChoice] = useState('');
  const [open, setOpen] = useState(false);
  const versions = useResource(async (signal) => {
    const [live, list] = await Promise.all([
      api.get<Release['release'] | null>('/game-release', signal),
      api.get<Release[]>('/admin/game-releases', signal)
    ]);
    return { live, drafts: list.filter((r) => r.status === 'draft') };
  }, []);
  const { live, drafts = [] } = versions.data ?? {};
  const draft = drafts.find((r) => r.release.id === choice) ?? drafts[0];
  const resource = useReleaseBalance(live?.id, draft?.release.id, draft?.revision, true, !!versions.data);
  const rows = versions.loading || versions.error ? undefined : resource.data?.rows;
  const target = '/game-releases?catalog=' + (draft ? encodeURIComponent(draft.release.id) : 'new');
  const reload = () => {
    versions.reload();
    resource.reload();
  };
  const error = versions.error || resource.error;
  return (
    <Status.Provider value={{ rows, reload }}>
      <div className="mb-5 space-y-4">
        <Card
          title="Trạng thái phát hành"
          description={
            'Đang áp dụng · ' + (live?.version ?? (versions.loading ? 'Đang tải…' : 'Chưa có phiên bản'))
          }
          actions={
            <>
              <Button onClick={reload} disabled={versions.loading || resource.loading}>
                Làm mới
              </Button>
              {rows && (
                <Button onClick={() => setOpen(!open)} aria-expanded={open}>
                  {open ? 'Thu gọn' : 'Xem đối chiếu'}
                </Button>
              )}
            </>
          }
        >
          {error != null ? (
            <ErrorState error={error} onRetry={reload} />
          ) : !rows ? (
            <p role="status">Đang đối chiếu dữ liệu…</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                {draft && (
                  <label className="min-w-0 text-sm">
                    Bản nháp{' '}
                    <select
                      className="input max-w-full"
                      value={draft.release.id}
                      onChange={(e) => setChoice(e.target.value)}
                    >
                      {drafts.map((r) => (
                        <option key={r.release.id} value={r.release.id}>
                          {r.release.version}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <Link className="btn btn-secondary" to={target}>
                  {draft ? 'Xem trước khi nhập danh mục' : 'Tạo bản nháp'}
                </Link>
                <Link className="text-sm underline" to="/game-releases">
                  Phiên bản luật
                </Link>
              </div>
              <p className="mt-3 text-sm text-ink-muted">
                Lưu danh mục chưa áp dụng cho trận mới. Khi nhập, toàn bộ danh mục trong nháp sẽ được thay thế, kể
                cả SP đã chỉnh riêng.
              </p>
            </>
          )}
        </Card>
        {open && rows && (
          <BalanceTable
            rows={rows}
            active={live?.version}
            selected={draft?.release.version}
            catalog
            initial={kind}
          />
        )}
      </div>
      {children}
    </Status.Provider>
  );
}
