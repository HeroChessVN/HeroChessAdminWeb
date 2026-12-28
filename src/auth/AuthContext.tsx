// Vai trò file: Nguồn sự thật về phiên đăng nhập. Cung cấp user, quyền, hàm login/logout và refresh token.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as api from '../lib/api';
import { clearSession, readSession, toSession, writeSession, type Session } from '../lib/session';
import { parsePermissions } from '../lib/permissions';
import type { MeDto } from '../lib/types';

interface AuthContextValue {
  ready: boolean;
  isSuperAdmin: boolean;
  authenticated: boolean;
  user: MeDto | null;
  permissions: ReturnType<typeof parsePermissions>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(() => readSession());
  const [isSuperAdmin, setSuperAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  const refreshInFlight = useRef<Promise<string | null> | null>(null);

  const logout = useCallback(() => {
    setSuperAdmin(false);
    clearSession();
    api.setAccessToken('');
    setSession(readSession());
  }, []);

  // loadProfile: Lấy /api/v1/me và quyền của tài khoản.
  const loadProfile = useCallback(async (accessToken: string) => {
    api.setAccessToken(accessToken);
    const user = await api.api.get<MeDto>('/me');
    const access = await api.api.get<{ permissions: string[]; isSuperAdmin: boolean }>('/admin/me');
    const permissions = parsePermissions(access.permissions);
    if (!permissions) throw new Error('Không tải được quyền quản trị. Vui lòng thử lại.');
    return { user, permissions, isSuperAdmin: access.isSuperAdmin === true };
  }, []);

  const refresh = useCallback(async (): Promise<string | null> => {
    if (refreshInFlight.current) return refreshInFlight.current;
    const current = readSession();
    if (!current.refreshToken) return null;
    const task = (async () => {
      try {
        const tokens = await api.refresh(current.refreshToken);
        api.setAccessToken(tokens.accessToken);
        const next = toSession(tokens, current.user, current.permissions);
        writeSession(next);
        setSession(next);
        return tokens.accessToken;
      } catch {
        logout();
        return null;
      } finally {
        refreshInFlight.current = null;
      }
    })();
    refreshInFlight.current = task;
    return task;
  }, [logout]);

  // configureAuth: Gắn client HTTP với phiên hiện tại.
  useEffect(() => {
    api.configureAuth({
      getAccessToken: () => readSession().accessToken,
      onUnauthorized: logout,
      refresh
    });
  }, [logout, refresh]);

  // bootstrap: Khôi phục phiên từ sessionStorage và làm mới token nếu cần.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = readSession();
      if (!stored.accessToken) {
        setReady(true);
        return;
      }
      api.setAccessToken(stored.accessToken);
      try {
        const profile = await loadProfile(stored.accessToken);
        if (cancelled) return;
        setSuperAdmin(profile.isSuperAdmin);
        const next = { ...readSession(), user: profile.user, permissions: profile.permissions };
        writeSession(next);
        setSession(next);
      } catch {
        if (!cancelled) logout();
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadProfile, logout]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const tokens = await api.login(email, password);
      api.setAccessToken(tokens.accessToken);
      const profile = await loadProfile(tokens.accessToken).catch(error => {
        logout();
        throw error;
      });
      setSuperAdmin(profile.isSuperAdmin);
      const next = toSession(tokens, profile.user, profile.permissions);
      writeSession(next);
      setSession(next);
    },
    [loadProfile, logout]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      ready, isSuperAdmin,
      authenticated: session.accessToken !== '',
      user: session.user,
      permissions: session.permissions,
      login: signIn,
      logout
    }),
    [ready, isSuperAdmin, session, signIn, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// useAuth: Hook truy cập phiên đăng nhập.
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
