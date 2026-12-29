import { useEffect } from 'react';
import { dailyPath, playersPath, usePlayerStatistics } from '../lib/playerStatistics';
import { ArrowLeft, Trophy, Users, Swords, Store } from 'lucide-react';
import { Link, useSearchParams, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, PERMISSION_ANALYTICS, PERMISSION_GIFTCODE, PERMISSION_READ, PERMISSION_SHOP } from '../lib/permissions';

export function useStatisticsSections() {
  const { permissions } = useAuth();

  return [
    { path: '/statistics/rankings', icon: Trophy, label: 'Bảng xếp hạng', allowed: hasPermission(permissions, PERMISSION_READ) },
    { path: playersPath, icon: Users, label: 'Người chơi', allowed: hasPermission(permissions, PERMISSION_READ) },
    { path: '/statistics/matches', icon: Swords, label: 'Trận đấu, tướng và đấu với máy', allowed: hasPermission(permissions, PERMISSION_ANALYTICS) },
    { path: '/statistics/commerce', icon: Store, label: 'Cửa hàng và mã quà tặng', allowed: hasPermission(permissions, PERMISSION_SHOP) || hasPermission(permissions, PERMISSION_GIFTCODE) }
  ].filter(section => section.allowed);
}

export function StatisticsNav({ contextQuery = '' }: { contextQuery?: string }) {
  const sections = useStatisticsSections();
  const { pathname, search } = useLocation();
  const { daily, dailyLink } = usePlayerStatistics();
  const current = pathname.replace(/\/$/, '');
  const playerLink = current === dailyPath ? dailyPath + search :
    current !== playersPath && daily ? dailyLink(contextQuery) : playersPath + contextQuery;
  return <nav aria-label="Thống kê chi tiết" className="grid w-full grid-cols-2 gap-1 md:flex md:w-auto md:flex-1 md:flex-wrap">
    {sections.map(({ path, label, icon: Icon }) => <NavLink key={path} end={path !== playersPath}
      to={path === playersPath ? playerLink : path + contextQuery}
      className={({ isActive }) => 'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ' +
        (isActive ? 'bg-gold-500 text-on-accent' : 'hover:bg-surface-2 hover:text-gold-500')}>
      {({ isActive }) => <><Icon size={17} className={isActive ? 'shrink-0' : 'shrink-0 text-gold-500'} aria-hidden />{label}</>}
    </NavLink>)}
  </nav>;
}

export function StatisticsLayout() {
  const sections = useStatisticsSections();
  const [params] = useSearchParams();
  const { permissions } = useAuth();
  const { pathname } = useLocation();
  const path = pathname.replace(/\/$/, '');
  const { remember, dailyLink, last } = usePlayerStatistics();
  const allowed = sections.some(section => section.path === (path === dailyPath ? playersPath : path));
  useEffect(() => {
    if (allowed) remember(path, params);
  }, [allowed, path, params, remember]);

  const first = sections[0];
  if (!first) return <Navigate to="/403" replace />;
  if (path === '/statistics') {
    const resume = last === dailyPath ? playersPath : last;
    const section = sections.find(item => item.path === resume) ?? first;
    return <Navigate to={section.path === playersPath && last === dailyPath ? dailyLink() : section.path} replace />;
  }
  if (!allowed) return <Navigate to="/403" replace />;

  const back = new URLSearchParams();
  const context = new URLSearchParams();
  for (const key of ['period', 'group', 'fromPage']) {
    const value = params.get(key);
    if (value) {
      context.set(key, value);
      back.set(key === 'fromPage' ? 'page' : key, value);
    }
  }
  return <div className="mx-auto max-w-7xl space-y-5">
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-panel p-2">
      <StatisticsNav contextQuery={context.size ? '?' + context : ''} />
      {hasPermission(permissions, PERMISSION_READ) && <Link to={'/?' + back}
        className="ml-auto inline-flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm font-semibold text-gold-500 hover:underline">
        <ArrowLeft size={15} aria-hidden /> Về trang tổng quan
      </Link>}
    </div>
    <Outlet />
  </div>;
}