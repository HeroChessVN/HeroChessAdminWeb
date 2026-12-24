export type AnalyticsPeriod = '7' | '30' | '90' | 'all';

export function periodQuery(period: AnalyticsPeriod, now = new Date()): { from?: string; to?: string } {
  if (period === 'all') return {};
  return { from: new Date(now.getTime() - Number(period) * 86400000).toISOString(), to: now.toISOString() };
}

export const playerBatchSize = 50;

export function playerBatch(params: URLSearchParams) {
  const page = Number(params.get('playerBatch'));
  const offset = Number.isInteger(page) && page > 0 && (page - 1) * playerBatchSize <= 2_147_483_647 ? (page - 1) * playerBatchSize : 0;
  // The extra row tells us whether another batch exists without a separate count.
  return { offset, limit: playerBatchSize + 1, player: (params.get('playerSearch') ?? '').trim().slice(0, 100) };
}
