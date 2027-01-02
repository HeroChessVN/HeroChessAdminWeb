import { api } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { hasPermission, PERMISSION_RULESET } from '../../lib/permissions';
// Vai trò file: Khung ứng dụng — sidebar cố định (desktop) / overlay (tablet), header và vùng nội dung.

import { balanceLink } from '../../lib/balanceNavigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { motionAllowed } from '../../lib/motion';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

export function AppLayout() {
  const { permissions } = useAuth();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('admin-nav-collapsed') === '1'; } catch { return false; }
  });
  const toggleSidebar = () => {
    setCollapsed(!collapsed);
    try { localStorage.setItem('admin-nav-collapsed', collapsed ? '0' : '1'); } catch { /* Chế độ riêng tư */ }
  };
  const canReadRules = hasPermission(permissions, PERMISSION_RULESET);
  const release = useResource(signal => canReadRules ? api.get<{version:string}|null>('/game-release', signal) : Promise.resolve(null), [canReadRules]);
  const version = canReadRules && !release.error && !release.loading ? release.data?.version ?? 'Luật cũ' : undefined;
  useEffect(() => {
    window.addEventListener('admin:release-published', release.reload);
    return () => window.removeEventListener('admin:release-published', release.reload);
  }, [release.reload]);
  const mobileMenu = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const close = () => { if (desktop.matches) mobileMenu.current?.close(); };
    desktop.addEventListener('change', close);
    return () => desktop.removeEventListener('change', close);
  }, []);
  const location = useLocation();
  const [positions] = useState(() => new Map<string, number>());
  const [lastStats, setLastStats] = useState('/statistics');
  const [lastOverview, setLastOverview] = useState('/');
  const params = new URLSearchParams(location.search);
  const path = location.pathname.replace(/\/$/, '') || '/';
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    query.delete('match');
    const target = path + (query.size ? '?' + query : '');
    if (path === '/statistics') setLastStats(target);
    if (path === '/') setLastOverview(target);
  }, [path, location.search]);
  // Chuyển trang: nội dung mới hiện dần. Bỏ qua khi trang mở sẵn popup, vì transform làm lệch phần tử fixed.
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!motionAllowed() || main.current?.querySelector('[role="dialog"]')) return;
    main.current?.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }, [path]);
  const destinations: Record<string, string> = {
    '/': path === '/statistics' || path === '/' ? balanceLink(params, 'overview') : lastOverview,
    '/statistics': path === '/statistics' ? balanceLink(params, params.get('section') || 'heroes')
      : path === '/' ? balanceLink(params, 'heroes') : lastStats
  };

  const title = (path === '/' || path === '/statistics') && (params.has('hero') || params.has('account') || params.has('report') || params.has('skill') || params.has('faction')) ? 'Lịch sử trận đấu' : titleFor(location.pathname);
  useEffect(() => {
    const original = document.title;
    document.title = `${title} — Hero Chess`;
    return () => { document.title = original; };
  }, [title]);

  return (
    <div className="flex min-h-screen bg-surface">
      {/* Sidebar cố định trên desktop */}
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-panel focus:p-3"
        onClick={e => { e.preventDefault(); main.current?.focus(); }}>Đến nội dung chính</a>
      <aside className={'hidden shrink-0 border-r border-navy-700 lg:block ' + (collapsed ? 'w-[72px]' : 'w-[248px]')}>
        <div className="sticky top-0 h-screen">
          <Sidebar collapsed={collapsed} onToggle={toggleSidebar} version={version} destinations={destinations} permissions={permissions} />
        </div>
      </aside>

      {/* Sidebar overlay cho tablet/mobile */}
      <dialog ref={mobileMenu} aria-label="Menu quản trị"
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-black/45">
        <div className="flex h-full">
          <div className="motion-drawer w-[min(248px,80vw)] shrink-0 border-r border-navy-700">
            <Sidebar version={version} destinations={destinations} permissions={permissions} onNavigate={() => mobileMenu.current?.close()} />
          </div>
          <button type="button" className="flex-1 self-stretch text-white" aria-label="Đóng thanh điều hướng" onClick={() => mobileMenu.current?.close()}>
            <span aria-hidden className="absolute right-3 top-3 rounded-full bg-navy-900 px-3 py-1 text-xl">×</span>
          </button>
        </div>
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <Header title={title} onOpenSidebar={() => mobileMenu.current?.showModal()} />
        <main id="admin-main" tabIndex={-1} ref={main} className="flex-1 p-4 sm:p-6">
          {typeof location.state?.dashboard === 'string' && location.state.dashboard.startsWith('?') &&
            <Link to={'/' + location.state.dashboard} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-gold-500 hover:underline">
              <ArrowLeft size={15} aria-hidden /> Về trang tổng quan
            </Link>}
          <Outlet context={positions} />
        </main>
      </div>
    </div>
  );
}

// titleFor: Tiêu đề header theo đường dẫn hiện tại.
function titleFor(pathname: string): string {
  if (pathname.startsWith('/heroes')) return 'Quản lý tướng';
  if (pathname.startsWith('/skills')) return 'Thông số kỹ năng';
  if (pathname.startsWith('/shop')) return 'Quản lý cửa hàng';
  if (pathname.startsWith('/players')) return 'Quản lý người chơi';
  if (pathname.startsWith('/gift-codes')) return 'Quản lý mã quà tặng';
  if (pathname.startsWith('/matches')) return 'Lịch sử trận đấu';
  if (pathname.startsWith('/statistics')) return 'Thống kê';
  if (pathname.startsWith('/admin')) return 'Tài khoản quản trị';
  if (pathname.startsWith('/game-releases')) return 'Phiên bản luật';
  if (pathname.startsWith('/audit')) return 'Nhật ký thao tác';
  return 'Tổng quan';
}
