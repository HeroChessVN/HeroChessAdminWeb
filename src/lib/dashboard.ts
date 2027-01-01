import type { Comparison } from './releaseBalance.ts';
export type ActivityPoint = { newPlayers: number; coinSpent: string };
export function dailyTotals(points: ActivityPoint[]) {
  if (!points.length) return null;
  return points.reduce(
    (total, p) => ({
      newPlayers: total.newPlayers + p.newPlayers,
      spent: total.spent + BigInt(p.coinSpent)
    }),
    { newPlayers: 0, spent: 0n }
  );
}

export function pendingChanges(rows: Comparison[]) {
  const changed = rows.filter((r) => r.needsImport && !r.catalog?.blocked);
  return {
    skills: changed.filter((r) => r.kind === 'team' || r.kind === 'trait').length,
    heroes: changed.filter((r) => r.kind === 'hero').length,
    missing: rows.filter((r) => r.kind === 'hero' && r.catalog?.blocked === 'Thiếu mô hình').length
  };
}
