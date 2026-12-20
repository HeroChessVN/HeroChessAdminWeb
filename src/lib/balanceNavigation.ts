import { useLayoutEffect } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';

// Only carry table filters across sections. Match and player filters belong to one hero.
export function balanceParams(source: URLSearchParams, section: string, period = source.get('period') || '30') {
  const query = new URLSearchParams({ period });
  if (section !== 'overview') query.set('section', section);
  for (const key of ['class', 'sort', 'page', 'sample']) {
    const value = source.get(key);
    if (value && (key !== 'page' || period === (source.get('period') || '30'))) query.set(key, value);
  }
  return query;
}

export function balanceLink(source: URLSearchParams, section: string) {
  return (section === 'overview' ? '/' : '/statistics') + '?' + balanceParams(source, section);
}

// Restore only after the rows have rendered. The drawer shares its list's scroll position.
export function useBalanceScroll(ready: boolean, visit = '') {
  const positions = useOutletContext<Map<string, number>>();
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  params.delete('match');
  if (!params.has('period')) params.set('period', '30');
  if (pathname === '/statistics' && !params.has('section')) params.set('section', 'heroes');
  if (pathname === '/' && !params.has('hero') && !params.has('account') && !params.has('report')) {
    for (const key of ['class', 'sort', 'page', 'sample']) params.delete(key);
  }
  params.sort();
  const key = visit + ':' + pathname + '?' + params;
  useLayoutEffect(() => {
    if (!ready) return;
    window.scrollTo(0, positions.get(key) ?? 0);
    const remember = () => {
      positions.set(key, window.scrollY);
      if (positions.size > 60) positions.delete(positions.keys().next().value!);
    };
    window.addEventListener('scroll', remember);
    return () => window.removeEventListener('scroll', remember);
  }, [positions, key, ready]);
}
