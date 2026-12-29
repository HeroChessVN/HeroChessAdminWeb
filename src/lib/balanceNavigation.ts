import { useLayoutEffect } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';

// Only carry table filters across sections. Match and player filters belong to one hero.
export function balanceParams(source: URLSearchParams, section: string, period = source.get('period') || '30') {
  const query = new URLSearchParams({ period });
  if (section !== 'overview') query.set('section', section);
  for (const key of ['class', 'sort', 'page', 'sample', 'view', 'chartType']) {
    const value = source.get(key);
    if (value && (key !== 'page' || period === (source.get('period') || '30'))) query.set(key, value);
  }
  if (section === 'players') {
    if (period === (source.get('period') || '30') && source.has('playerBatch'))
      query.set('playerBatch', source.get('playerBatch')!);
    for (const key of ['comparePlayers', 'playerSearch', 'mode', 'outcome', 'trendUnit']) {
      const value = source.get(key);
      if (value) query.set(key, value);
    }
  }
  if (section === 'heroes' || section === 'teams') {
    const keys = section === 'heroes' ? ['compare', 'trendUnit']
      : ['compareFactions', 'compareSkills', 'compareGroup', 'compareUsage', 'trendUnit'];
    for (const key of keys) {
      const value = source.get(key);
      if (value) query.set(key, value);
    }
  }
  if (section === 'overview' && source.get('points') === 'all') query.set('points', 'all');
  if (section === 'overview' && source.get('focusHero')) query.set('focusHero', source.get('focusHero')!);
  if (period !== (source.get('period') || '30')) query.delete('trendUnit');
  source.forEach((value, key) => {
    if (!key.startsWith('table.')) return;
    if (key.endsWith('.page') && period !== (source.get('period') || '30')) return;
    query.set(key, value);
  });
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
  // Sorting or typing in a table must not scroll back to the page heading.
  for (const key of [...params.keys()]) {
    if (key.startsWith('table.') || key === 'page') params.delete(key);
  }
  params.delete('match');
  params.delete('trendUnit');
  for (const key of ['view', 'compareGroup', 'compareUsage', 'metric']) params.delete(key);
  params.delete('chartType');
  params.delete('hiddenLines');
  params.delete('focusHero');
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
