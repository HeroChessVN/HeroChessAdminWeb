export type AnalyticsPeriod = '7' | '30' | '90' | 'all';

export function periodQuery(period: AnalyticsPeriod, now = new Date()): { from?: string; to?: string } {
  if (period === 'all') return {};
  return { from: new Date(now.getTime() - Number(period) * 86400000).toISOString(), to: now.toISOString() };
}
