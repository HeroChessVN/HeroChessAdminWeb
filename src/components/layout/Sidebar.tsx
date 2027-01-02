// Vai trò file: Sidebar — điều hướng chính của AdminWeb.
// Mục menu được ẩn theo quyền của tài khoản (chỉ để ẩn/hiện; server vẫn là nơi kiểm tra thật).

import { NavLink } from 'react-router-dom';
import {
  PanelLeftClose,
  PanelLeftOpen,
  BarChart3,
  BookOpen,
  Crown,
  Gift,
  History,
  LayoutDashboard,
  ShieldCheck,
  ShoppingBag,
  Swords,
  Users,
  Zap
} from 'lucide-react';
import type { ComponentType } from 'react';
import logo from '../../assets/logo.svg';
import {
  hasPermission,
  PERMISSION_ADMIN,
  PERMISSION_ANALYTICS,
  PERMISSION_AUDIT,
  PERMISSION_GIFTCODE,
  PERMISSION_HERO,
  PERMISSION_PLAYER,
  PERMISSION_READ,
  PERMISSION_SHOP,
  PERMISSION_RULESET,
  type PermissionSet
} from '../../lib/permissions';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  domain: string;
  end?: boolean;
}

export const adminNavItems: NavItem[] = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, domain: PERMISSION_READ, end: true },
  { to: '/heroes', label: 'Tướng', icon: Crown, domain: PERMISSION_HERO },
  { to: '/skills', label: 'Kỹ năng', icon: Zap, domain: PERMISSION_HERO },
  { to: '/shop', label: 'Cửa hàng', icon: ShoppingBag, domain: PERMISSION_SHOP },
  { to: '/players', label: 'Người chơi', icon: Users, domain: PERMISSION_PLAYER },
  { to: '/gift-codes', label: 'Mã quà tặng', icon: Gift, domain: PERMISSION_GIFTCODE },
  { to: '/matches', label: 'Trận đấu', icon: Swords, domain: PERMISSION_ANALYTICS },
  { to: '/statistics', label: 'Thống kê', icon: BarChart3, domain: PERMISSION_ANALYTICS },
  { to: '/admin', label: 'Tài khoản quản trị', icon: ShieldCheck, domain: PERMISSION_ADMIN },
  { to: '/game-releases', label: 'Phiên bản luật', icon: BookOpen, domain: PERMISSION_RULESET },
  { to: '/audit', label: 'Nhật ký thao tác', icon: History, domain: PERMISSION_AUDIT }
];

interface SidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
  version?: string;
  destinations: Record<string, string>;
  permissions: PermissionSet;
  onNavigate?: () => void;
}

const sections = [
  { title: '', paths: ['/'] },
  { title: 'Nội dung game', paths: ['/heroes', '/skills', '/game-releases'] },
  { title: 'Vận hành', paths: ['/players', '/matches', '/shop', '/gift-codes'] },
  { title: 'Phân tích', paths: ['/statistics'] },
  { title: 'Hệ thống', paths: ['/admin', '/audit'] }
];

const apiHost = new URL(import.meta.env.VITE_ADMIN_API_URL || '/api/v1', window.location.href).host;
const environment = import.meta.env.VITE_ADMIN_ENV?.trim() || apiHost;

export function Sidebar({ permissions, onNavigate, destinations, collapsed, onToggle, version }: SidebarProps) {
  const visible = adminNavItems.filter((item) => hasPermission(permissions, item.domain));
  return (
    <nav className="sidebar flex h-full w-full flex-col bg-navy-900" aria-label="Điều hướng quản trị">
      <div className="flex h-16 shrink-0 items-center justify-center gap-2 border-b border-navy-700 px-3">
        {!collapsed && (
          <>
            <img src={logo} alt="" className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-bold text-night-ink">Hero Chess</p>
              <p className="text-xs text-night-muted">Quản trị trò chơi</p>
            </div>
          </>
        )}
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            className="rounded-lg p-2 text-night-muted hover:bg-navy-800"
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {sections.map((section) => {
          const items = section.paths.flatMap((path) => visible.filter((item) => item.to === path));
          if (!items.length) return null;
          return (
            <div key={section.title}>
              {section.title &&
                (collapsed ? (
                  <hr className="mb-2 border-navy-700" />
                ) : (
                  <h2 className="mb-1 px-3 text-xs font-semibold tracking-wide text-night-muted">
                    {section.title}
                  </h2>
                ))}
              <ul className="space-y-0.5">
                {items.map(({ icon: Icon, label, to, end }) => (
                  <li key={to}>
                    <NavLink
                      to={destinations[to] ?? to}
                      end={end}
                      onClick={onNavigate}
                      aria-label={label}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ' +
                        (collapsed ? 'justify-center ' : '') +
                        (isActive
                          ? 'bg-moon/10 font-semibold text-moon'
                          : 'text-night-muted hover:bg-navy-800 hover:text-night-ink')
                      }
                    >
                      <Icon size={17} className="shrink-0" />
                      {!collapsed && label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {!collapsed && (
        <div className="shrink-0 border-t border-navy-700 px-5 py-3 text-xs text-night-muted">
          <p className="break-all" title={apiHost}>
            Môi trường · {environment}
          </p>
          {version && <p className="mt-1 break-all font-semibold text-night-ink">Luật · {version}</p>}
        </div>
      )}
    </nav>
  );
}
