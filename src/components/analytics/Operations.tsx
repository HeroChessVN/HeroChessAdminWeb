import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, Swords, Users, Coins, UserPlus, CircleAlert } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import {
  hasPermission,
  PERMISSION_ADMIN,
  PERMISSION_HERO,
  PERMISSION_RULESET,
  PERMISSION_AUDIT
} from '../../lib/permissions';
import { api } from '../../lib/api';
import { dailyTotals, pendingChanges, type ActivityPoint } from '../../lib/dashboard';
import { formatCoin, formatDateTime, formatNumber } from '../../lib/format';
import type { AdminStatsDto, AdminAccountPageDto, AdminAuditPageDto } from '../../lib/types';
import { auditPresentation, shortAuditId } from '../../lib/auditPresentation';
import { useResource } from '../../lib/useResource';
import { useReleaseBalance } from '../../lib/useReleaseBalance';
import type { Release } from '../../lib/releaseEditor';
import type { Workshop } from '../../lib/releaseBalance';
import { Metric, StatisticsCard as Card } from './StatisticsUI';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { ErrorState } from '../ui/ErrorState';

type ActivityDay = { day: string; active: number; matches: number };
function Trend({ days }: { days: ActivityDay[] }) {
  const max = Math.max(1, ...days.flatMap((d) => [d.active, d.matches]));
  return (
    <Card
      title="Hoạt động trò chơi"
      description={
        days.length
          ? days[0]!.day.split('-').reverse().join('/') +
            ' – ' +
            days[days.length - 1]!.day.split('-').reverse().join('/') +
            ' · Giờ Việt Nam'
          : '7 ngày gần nhất'
      }
    >
      {!days.length ? (
        <p>Chưa có dữ liệu hoạt động.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-muted">
            {['Tài khoản hoạt động', 'Trận hoàn tất'].map((label, i) => (
              <span key={label} className="flex items-center gap-2">
                <span className={'size-3 rounded-sm ' + (i ? 'bg-amber-500' : 'bg-sky-600')} />
                {label}
              </span>
            ))}
          </div>
          <div className="mt-5 flex gap-2 text-xs tabular-nums text-ink-muted" aria-hidden>
            <div className="flex h-36 flex-col justify-between text-right">
              <span>{formatNumber(max)}</span>
              <span>0</span>
            </div>
            <div className="grid min-w-0 flex-1 grid-cols-7 gap-1">
              {days.map((day) => (
                <div
                  key={day.day}
                  className="text-center"
                  title={day.active + ' tài khoản · ' + day.matches + ' trận'}
                >
                  <div className="mb-2 flex h-36 items-end justify-center gap-0.5 border-y border-border bg-surface">
                    {[day.active, day.matches].map((value, i) => (
                      <div
                        key={i}
                        className={'w-1/3 max-w-5 rounded-t-sm ' + (i ? 'bg-amber-500' : 'bg-sky-600')}
                        style={{ height: value ? 'max(2px, ' + (100 * value) / max + '%)' : 0 }}
                      />
                    ))}
                  </div>
                  {day.day.slice(-2)}
                </div>
              ))}
            </div>
          </div>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer py-1 font-medium">Xem số liệu từng ngày</summary>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Tài khoản hoạt động</th>
                    <th>Trận hoàn tất</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d.day}>
                      <th scope="row">{d.day.split('-').reverse().join('/')}</th>
                      <td>{formatNumber(d.active)}</td>
                      <td>{formatNumber(d.matches)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </Card>
  );
}

function RecentAudit({ accounts }: { accounts: boolean }) {
  const recent = useResource<AdminAuditPageDto>((s) => api.get('/admin/audit?limit=5', s), []);
  const names = useResource(
    async (s) => {
      if (!accounts) return null;
      const page = await api.get<AdminAccountPageDto>('/admin/accounts', s);
      return new Map(page.items.map((a) => [a.id, a.displayName]));
    },
    [accounts]
  );
  const { user } = useAuth();
  return (
    <Card
      title="Hoạt động quản trị"
      actions={
        <Link className="text-sm font-semibold underline" to="/audit">
          Xem nhật ký
        </Link>
      }
    >
      {recent.error ? (
        <ErrorState error={recent.error} onRetry={recent.reload} />
      ) : recent.loading ? (
        <Skeleton className="h-40" />
      ) : !recent.data?.items.length ? (
        <p>Chưa có hoạt động.</p>
      ) : (
        <ul className="divide-y divide-border">
          {recent.data.items.map((row) => {
            const info = auditPresentation(row);
            const actor =
              (accounts && names.data?.get(row.actorUserId)) ||
              (row.actorUserId === user?.userId ? user.displayName : shortAuditId(row.actorUserId));
            return (
              <li key={row.id}>
                <Link
                  className="block break-words py-2 text-sm hover:underline"
                  to={'/audit?' + new URLSearchParams({ type: row.entityType, id: row.entityId })}
                >
                  <strong>{actor}</strong> · {info.action}
                  {info.target ? ' · ' + info.target : ''}
                  <time className="block text-xs text-ink-muted" dateTime={row.createdAt}>
                    {formatDateTime(row.createdAt)}
                  </time>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Tasks({ hero, rules }: { hero: boolean; rules: boolean }) {
  const versions = useResource(
    async (s) => {
      if (!rules) return null;
      const [list, live] = await Promise.all([
        api.get<Release[]>('/admin/game-releases', s),
        hero ? api.get<Release['release'] | null>('/game-release', s) : null
      ]);
      return { drafts: list.filter((r) => r.status === 'draft'), live };
    },
    [rules, hero]
  );
  const live = versions.data?.live;
  const checkModels = hero && (!rules || (!versions.loading && !live));
  const workshop = useResource(
    async (s) => (checkModels ? api.get<Workshop>('/admin/hero-workshop', s) : null),
    [checkModels]
  );
  const comparison = useReleaseBalance(
    live?.id,
    undefined,
    undefined,
    true,
    hero && rules && !!live && !versions.error
  );
  const rows = comparison.data?.rows;
  const counts = rows ? pendingChanges(rows) : null;
  const drafts = versions.error ? [] : (versions.data?.drafts ?? []);
  const missing = counts?.missing ?? workshop.data?.heroes.filter((h) => h.isEnabled && !h.hasModel).length ?? 0;
  const loading = versions.loading || workshop.loading || comparison.loading;
  const failed = [versions, workshop, comparison].find((r) => r.error);
  const tasks = [
    {
      count: drafts.length,
      label: 'bản nháp chưa phát hành',
      to:
        drafts.length === 1
          ? '/game-releases?version=' + encodeURIComponent(drafts[0]!.release.id)
          : '/game-releases'
    },
    { count: missing, label: 'tướng đang bật thiếu mô hình', to: '/heroes?section=sp&missing=1' },
    { count: counts?.skills ?? 0, label: 'kỹ năng hoặc nội tại khác bản đang chạy', to: '/skills' },
    { count: counts?.heroes ?? 0, label: 'tướng khác bản đang chạy', to: '/heroes' }
  ].filter((t) => t.count);
  return (
    <Card title="Cần xử lý">
      {loading ? (
        <Skeleton className="h-16" />
      ) : (
        <>
          {tasks.length > 0 ? (
            <ul className="divide-y divide-border">
              {tasks.map((t) => (
                <li key={t.to}>
                  <Link to={t.to} className="flex items-center gap-3 py-2 text-sm hover:underline">
                    <CircleAlert size={17} aria-hidden className="shrink-0 text-amber-600" />
                    <span className="flex-1">
                      <strong>{formatNumber(t.count)}</strong> {t.label}
                    </span>
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            !failed &&
            !(hero && rules && !live) && (
              <p className="text-sm text-ink-muted">Không có cảnh báo trong phạm vi đã kiểm tra.</p>
            )
          )}
          {hero && rules && !live && !versions.error && (
            <p className="text-sm text-ink-muted">Chưa có phiên bản đang chạy để đối chiếu danh mục.</p>
          )}
          {failed && (
            <ErrorState title="Chưa kiểm tra được đầy đủ cảnh báo" error={failed.error} onRetry={failed.reload} />
          )}
        </>
      )}
    </Card>
  );
}

function Snapshot() {
  const { permissions } = useAuth();
  const can = (domain: string) => hasPermission(permissions, domain);
  const hero = can(PERMISSION_HERO),
    rules = can(PERMISSION_RULESET),
    audit = can(PERMISSION_AUDIT);
  const stats = useResource<AdminStatsDto>((s) => api.get('/admin/stats', s), []);
  const week = useResource<ActivityDay[]>((s) => api.get('/admin/analytics/telemetry?days=7', s), []);
  const activity = useResource(
    async (s) =>
      dailyTotals(
        (await api.get<{ points: ActivityPoint[] }>('/admin/analytics/players/activity?period=day', s)).points
      ),
    []
  );
  const days = week.error || week.loading ? [] : (week.data?.slice(-7) ?? []);
  const latest = days.at(-1);
  return (
    <>
      <div
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
        aria-live="polite"
        aria-busy={stats.loading || activity.loading || week.loading}
      >
        <Metric
          icon={Swords}
          label="Trận đang chơi"
          value={formatNumber(stats.data?.activeMatches)}
          hint={stats.data ? 'Cập nhật ' + formatDateTime(stats.data.generatedAt) : undefined}
        />
        <Metric
          icon={Users}
          label="Tài khoản hoạt động"
          value={formatNumber(latest?.active)}
          hint={latest?.day.split('-').reverse().join('/')}
        />
        <Metric icon={UserPlus} label="Đăng ký mới" value={formatNumber(activity.data?.newPlayers)} />
        <Metric icon={Coins} label="Xu đã tiêu" value={formatCoin(activity.data?.spent.toString())} />
      </div>
      {[stats, activity, week].map((r, i) =>
        r.error ? (
          <ErrorState
            key={i}
            title={
              [
                'Không tải được số trận đang chơi',
                'Không tải được đăng ký mới và xu đã tiêu',
                'Không tải được hoạt động 7 ngày'
              ][i]
            }
            error={r.error}
            onRetry={r.reload}
          />
        ) : null
      )}
      {(hero || rules) && <Tasks hero={hero} rules={rules} />}
      <div className={'grid gap-4 ' + (audit ? 'xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : '')}>
        {week.loading ? <Skeleton className="h-64" /> : !week.error && <Trend days={days} />}
        {audit && <RecentAudit accounts={can(PERMISSION_ADMIN)} />}
      </div>
    </>
  );
}

export function Operations() {
  const [revision, refresh] = useState(0);
  return (
    <section aria-label="Vận hành hôm nay" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Vận hành hôm nay</h2>
        <Button icon={<RefreshCw size={15} />} onClick={() => refresh((n) => n + 1)}>
          Làm mới
        </Button>
      </div>
      <Snapshot key={revision} />
    </section>
  );
}
