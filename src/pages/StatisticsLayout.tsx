import { Trophy, Users, Swords, Store } from 'lucide-react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, PERMISSION_ANALYTICS, PERMISSION_GIFTCODE, PERMISSION_READ, PERMISSION_SHOP } from '../lib/permissions';

export function useStatisticsSections() {
  const { permissions } = useAuth();

  return [
    { path: '/statistics/rankings', icon: Trophy, label: 'Bảng xếp hạng', allowed: hasPermission(permissions, PERMISSION_READ) },
    { path: '/statistics/players', icon: Users, label: 'Người chơi', allowed: hasPermission(permissions, PERMISSION_READ) },
    { path: '/statistics/matches', icon: Swords, label: 'Trận đấu, tướng và đấu với máy', allowed: hasPermission(permissions, PERMISSION_ANALYTICS) },
    { path: '/statistics/commerce', icon: Store, label: 'Cửa hàng và mã quà tặng', allowed: hasPermission(permissions, PERMISSION_SHOP) || hasPermission(permissions, PERMISSION_GIFTCODE) }
  ].filter(section => section.allowed);
}

export function StatisticsLayout() {
  const sections = useStatisticsSections();
  const { pathname } = useLocation();
  const first = sections[0];
  if (!first) return <Navigate to="/403" replace />;
  if (pathname === '/statistics' || pathname === '/statistics/') return <Navigate to={first.path} replace />;
  if (!sections.some(section => section.path === pathname.replace(/\/$/, ''))) return <Navigate to="/403" replace />;

  return <div className="space-y-5">
    <nav aria-label="Nhóm thống kê" className="flex flex-wrap gap-2 border-b border-border pb-3">
      {sections.map(section => <NavLink key={section.path} to={section.path} end
        className={({ isActive }) => 'rounded-lg border px-4 py-2 text-sm font-semibold ' +
          (isActive ? 'border-gold-500 bg-gold-500/10 text-gold-500' : 'border-border bg-panel text-ink-muted hover:border-gold-500')}>
        {section.label}
      </NavLink>)}
    </nav>
    <Outlet />
  </div>;
}