import { useCallback } from 'react';
import { useAuth } from '../auth/AuthContext';

export const playersPath = '/statistics/players';
export const dailyPath = playersPath + '/daily';

const contextKeys = ['period', 'group', 'fromPage'];
function pick(params: URLSearchParams, keys: string[]) {
  const result = new URLSearchParams();
  for (const key of keys) {
    const value = params.get(key);
    if (value) result.set(key, value);
  }
  return result;
}

export function usePlayerStatistics() {
  const { user } = useAuth();
  const key = 'statistics.players.' + user?.userId;
  const read = useCallback(() => {
    try {
      if (user) return new URLSearchParams(sessionStorage.getItem(key) ?? '');
    } catch { /* Trình duyệt chặn lưu trữ. */ }
    return new URLSearchParams();
  }, [key, user]);
  const saved = read();
  const remember = useCallback((path: string, params: URLSearchParams) => {
    if (!user) return;
    let saved = read();
    if (path === dailyPath) {
      saved = pick(params, [...contextKeys, 'range', 'indicator', 'date', 'page', 'listPage']);
      saved.set('daily', '1');
    } else if (path === playersPath) {
      saved.delete('daily');
    }
    saved.set('last', path);
    try {
      sessionStorage.setItem(key, saved.toString());
    } catch { /* Đường dẫn hiện tại vẫn chứa trạng thái của trang. */ }
  }, [key, user, read]);

  function dailyLink(context = '') {
    const query = pick(saved, [...contextKeys, 'range', 'indicator', 'date', 'page', 'listPage']);
    pick(new URLSearchParams(context), contextKeys).forEach((value, name) => query.set(name, value));
    return dailyPath + (query.size ? '?' + query : '');
  }

  return { remember, dailyLink, daily: saved.has('daily'), last: saved.get('last') };
}
