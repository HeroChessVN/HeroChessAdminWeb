// Vai trò file: Trang đăng nhập admin. Gọi POST /api/v1/auth/login?useCookies=false và lưu phiên.

import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, LogIn, ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../lib/api';
import { Button } from '../components/ui/Button';

export function LoginPage() {
  const { authenticated, ready, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (ready && authenticated) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? '/'} replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Không thể đăng nhập. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="w-full max-w-sm">
        <h1 className="text-center font-display text-[44px] font-bold leading-none text-ink sm:text-[60px]">Hero Chess</h1>

        <form className="mt-8" onSubmit={submit}>
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-danger/40 bg-danger-bg px-3 py-2.5 text-sm text-danger" role="alert">
              <ShieldAlert size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-ink" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                className="input min-h-12 px-3.5 text-base"
                value={email}
                onChange={event => setEmail(event.target.value)}
                autoComplete="username"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-ink" htmlFor="password">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input min-h-12 pl-3.5 pr-12 text-base"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-ink-muted hover:text-ink"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  aria-controls="password"
                  onClick={() => setShowPassword(visible => !visible)}
                >
                  {showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
                </button>
              </div>
            </div>
          </div>

          <Button type="submit" variant="primary" className="mt-7 min-h-12 w-full text-base" loading={loading} icon={<LogIn size={18} />}>
            Đăng nhập
          </Button>
        </form>

      </div>
    </main>
  );
}
