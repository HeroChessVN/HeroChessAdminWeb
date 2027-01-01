import { useLeaveGuard } from '../../lib/useUnsaved';
// Vai trò file: Header trên cùng — tiêu đề trang, thông tin tài khoản admin nút sáng/tối và đăng xuất.

import { useState } from 'react';
import { ChevronDown, LogOut, Menu, Moon, Sun } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { closeMotion } from '../../lib/motion';
import adminAvatar from '../../assets/admin-avatar.jpg';

interface HeaderProps {
  title: string;
  subtitle?: string;
  onOpenSidebar: () => void;
}

export function Header({ title, subtitle, onOpenSidebar }: HeaderProps) {
  const { leave } = useLeaveGuard();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  // index.html đặt data-theme trước khi vẽ trang để không nháy màu.
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const themeLabel = dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối';

  function toggleTheme() {
    const theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    setDark(!dark);
    try {
      localStorage.setItem('hero-chess-admin-theme', theme);
    } catch {
      // Trình duyệt chặn lưu trữ: vẫn đổi màu, chỉ không nhớ cho lần sau.
    }
  }

  return (
    <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between gap-4 border-b border-border bg-panel px-4 py-2 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" className="rounded-lg p-2 text-ink-muted hover:bg-panel-2 hover:text-ink lg:hidden" onClick={onOpenSidebar} aria-label="Mở thanh điều hướng">
          <Menu size={19} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-[22px] font-semibold leading-tight text-ink sm:text-[28px]">{title}</h1>
          {subtitle && <p className="truncate text-xs text-ink-muted sm:text-sm">{subtitle}</p>}
        </div>
      </div>

      <div className="relative flex shrink-0 items-center gap-2">
        <button type="button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} className="grid size-9 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-panel-2 hover:text-ink">
          {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
        </button>
        <button
          type="button"
          onClick={() => setMenuOpen(current => !current)}
          className="group flex items-center gap-2.5 rounded-lg p-1"
          aria-label={`Tài khoản ${user?.displayName ?? 'Quản trị viên'}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <img src={adminAvatar} alt="" className="size-9 rounded-full object-cover" />
          <span className="hidden max-w-40 truncate text-sm font-semibold text-ink sm:block">{user?.displayName ?? 'Quản trị viên'}</span>
          <span className="grid size-6 place-items-center rounded-md border border-border text-ink-muted transition-colors group-hover:border-border-strong group-hover:text-ink" aria-hidden>
            <ChevronDown size={14} className={`motion-safe:transition-transform motion-safe:duration-200 ${menuOpen ? 'rotate-180' : ''}`} />
          </span>
        </button>

        {menuOpen && (
          <>
            <button type="button" className="fixed inset-0 z-10 cursor-default" aria-label="Đóng bảng tài khoản" onClick={() => setMenuOpen(false)} />
            <div ref={closeMotion} className="motion-menu absolute right-0 top-full z-20 mt-1 min-w-40 rounded-card border border-border bg-panel p-1 shadow-[0_8px_24px_rgb(0_0_0/16%)]" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  leave(logout);
                }}
                className="flex min-h-9 w-full items-center gap-2.5 whitespace-nowrap rounded-[5px] px-2.5 text-sm text-ink hover:bg-panel-2"
              >
                <LogOut size={16} />
                Đăng xuất
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
