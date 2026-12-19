import { dailyPath, playersPath, usePlayerStatistics } from '../lib/playerStatistics';
import { Navigate, NavLink, useMatch, useSearchParams } from 'react-router-dom';
import { DailyActivity } from '../components/analytics/DashboardTelemetry';
import { PlayerActivity } from '../components/analytics/PlayerActivity';
import { CalendarDays, Coins, Users, UserCheck, UserLock } from 'lucide-react';
import { Metric, StatisticsHeading } from '../components/analytics/StatisticsUI';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { api } from '../lib/api';
import { formatCoin, formatNumber } from '../lib/format';
import type { AdminStatsDto } from '../lib/types';
import { useResource } from '../lib/useResource';

export function PlayerAnalyticsPage() {
  const [params] = useSearchParams();
  const daily = useMatch(dailyPath);
  const { dailyLink } = usePlayerStatistics();
  const context = new URLSearchParams(params);
  context.delete('view');
  if (!daily && params.get('view') === 'daily') {
    return <Navigate replace to={dailyPath + '?' + context} />;
  }
  for (const key of ['indicator', 'range', 'date', 'page', 'listPage']) context.delete(key);
  const tabs = [
    { label: 'Tổng quan người chơi', icon: Users, to: playersPath + '?' + context },
    { label: 'Hoạt động theo ngày', icon: CalendarDays, to: daily ? dailyPath + '?' + params : dailyLink(context.toString()) }
  ];
  return <>
    <nav aria-label="Thống kê người chơi" className="flex flex-wrap gap-1 border-b border-[#d1c5b3]">
      {tabs.map(({ label, icon: Icon, to }) => <NavLink key={label} end to={to}
        className={({ isActive }) => 'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-semibold ' +
          (isActive ? 'border-gold-500 text-gold-500' : 'border-transparent text-ink-muted hover:bg-surface-2')}>
        <Icon size={16} aria-hidden />{label}
      </NavLink>)}
    </nav>
    {daily ? <DailyActivity /> : <PlayerOverview />}
  </>;
}

function PlayerOverview() {
  const stats = useResource<AdminStatsDto>(signal => api.get('/admin/stats', signal), []);
  const metrics = stats.data && [
    ['Tổng tài khoản', stats.data.totalPlayers, Users],
    ['Tài khoản khả dụng', stats.data.activePlayers, UserCheck],
    ['Tài khoản bị khóa', stats.data.disabledPlayers, UserLock],
    ['Xu đang lưu thông', stats.data.totalCoinBalance, Coins, formatCoin]
  ] as const;

  return (
    <div className="space-y-5">
      <StatisticsHeading icon={Users} title="Người chơi" description="Tài khoản và số dư hiện tại" />
        {stats.error ? <ErrorState error={stats.error} onRetry={stats.reload} />
          : stats.loading ? <Skeleton className="h-20 w-full" />
          : metrics && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {metrics.map(([label, value, icon, format = formatNumber]) =>
              <Metric key={label} icon={icon} label={label} value={format(value)} />)}
          </div>}
      <PlayerActivity />
    </div>
  );
}
