// Vai trò file: Sidebar navy đậm — điều hướng chính của AdminWeb.
// Mục menu được ẩn theo quyền của tài khoản (chỉ để ẩn/hiện; server vẫn là nơi kiểm tra thật).

import { NavLink } from 'react-router-dom';
import {

  BarChart3,
  Gift,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  Swords,
  Users
} from 'lucide-react';
import type { ComponentType } from 'react';
import { hasPermission, PERMISSION_ADMIN, PERMISSION_ANALYTICS, PERMISSION_AUDIT, PERMISSION_GIFTCODE, PERMISSION_HERO, PERMISSION_PLAYER, PERMISSION_READ, PERMISSION_SHOP, PERMISSION_RULESET, type PermissionSet } from '../../lib/permissions';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  domain: string;
  end?: boolean;
}

export const adminNavItems: NavItem[] = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, domain: PERMISSION_READ, end: true },
  { to: '/heroes', label: 'Tướng', icon: Swords, domain: PERMISSION_HERO },
  { to: '/skills', label: 'Kỹ năng', icon: Swords, domain: PERMISSION_HERO },
  { to: '/shop', label: 'Cửa hàng', icon: ShoppingBag, domain: PERMISSION_SHOP },
  { to: '/players', label: 'Người chơi', icon: Users, domain: PERMISSION_PLAYER },
  { to: '/gift-codes', label: 'Mã quà tặng', icon: Gift, domain: PERMISSION_GIFTCODE },
  { to: '/matches', label: 'Trận đấu', icon: Swords, domain: PERMISSION_ANALYTICS },
  { to: '/statistics', label: 'Thống kê', icon: BarChart3, domain: PERMISSION_ANALYTICS },
  { to: '/admin', label: 'Tài khoản quản trị', icon: ShieldCheck, domain: PERMISSION_ADMIN },
  { to: '/game-releases', label: 'Phiên bản luật', icon: ScrollText, domain: PERMISSION_RULESET },
  { to: '/audit', label: 'Nhật ký thao tác', icon: ScrollText, domain: PERMISSION_AUDIT }
];

interface SidebarProps {
  destinations: Record<string, string>;
  permissions: PermissionSet;
  onNavigate?: () => void;
}

export function Sidebar({ permissions, onNavigate, destinations }: SidebarProps) {
  return (
    <nav className="sidebar flex h-full w-full flex-col bg-navy-900" aria-label="Điều hướng quản trị">
      <div className="flex items-center gap-2.5 border-b border-navy-700 px-5 py-4">
        <span className="grid size-9 place-items-center rounded-lg bg-moon/15 text-lg text-moon" aria-hidden>
          ♞
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-bold leading-none text-night-ink">Hero Chess</p>
          <p className="truncate text-xs text-night-muted">Trang quản trị trò chơi</p>
        </div>
      </div>

      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {adminNavItems
          .filter(item => hasPermission(permissions, item.domain))
          .map(item => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={destinations[item.to] ?? item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                      isActive ? 'bg-moon/15 font-semibold text-moon' : 'text-night-muted hover:bg-navy-800 hover:text-night-ink'
                    }`
                  }
                >
                  <Icon size={17} />
                  {item.label}
                </NavLink>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
