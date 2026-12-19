import { useSearchParams } from 'react-router-dom';
import { DailyActivity } from '../components/analytics/DashboardTelemetry';
import { PlayerActivity } from '../components/analytics/PlayerActivity';
import { Card } from '../components/ui/Card';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { api } from '../lib/api';
import { formatCoin, formatNumber } from '../lib/format';
import type { AdminStatsDto } from '../lib/types';
import { useResource } from '../lib/useResource';

export function PlayerAnalyticsPage() {
  const [params] = useSearchParams();
  return params.get('view') === 'daily' ? <DailyActivity /> : <PlayerOverview />;
}

function PlayerOverview() {
  const stats = useResource<AdminStatsDto>(signal => api.get('/admin/stats', signal), []);
  const metrics = stats.data && [
    ['Tổng tài khoản', stats.data.totalPlayers],
    ['Tài khoản khả dụng', stats.data.activePlayers],
    ['Tài khoản bị khóa', stats.data.disabledPlayers],
    ['Xu đang lưu thông', stats.data.totalCoinBalance, formatCoin]
  ] as const;

  return (
    <div className="space-y-5">
      <Card title="Tài khoản và số dư hiện tại">
        {stats.error ? <ErrorState error={stats.error} onRetry={stats.reload} />
          : stats.loading ? <Skeleton className="h-20 w-full" />
          : metrics && <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {metrics.map(([label, value, format = formatNumber]) => <div key={label} className="rounded-lg border border-border bg-surface-2 p-3">
              <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
              <dd className="mt-1 break-all text-lg font-semibold tabular-nums text-ink">{format(value)}</dd>
            </div>)}
          </dl>}
      </Card>
      <PlayerActivity />
    </div>
  );
}
