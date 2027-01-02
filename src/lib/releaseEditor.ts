import type { LamSonTiming } from './skillTimings.ts';
export type Policy = { minimum: number; maximum: number; step: number };
export type Release = {
  lamSon?: LamSonTiming | null;
  upgradeLamSon?: boolean;
  release: {
    id: string;
    version: string;
    configuration: Record<string, number>;
    changelogTitle: string;
    changelogBody: string;
    minClientVersion: string;
    publishedAt: string | null;
  };
  status: string;
  revision: number;
  parameterPolicy: Record<string, Policy>;
  heroes: {
    id: string;
    name: string;
    classCode: string;
    setupPoints: number;
    isEnabled: boolean;
    estimate?: { suggested: number };
  }[];
};
export type PolicyVersion = { revision: number; policy: Record<string, Policy> };
export type Metadata = { technicalLimits: Record<string, Policy>; eloKFactors: number[] };

export const groups: Record<string, string[]> = {
  'Đội hình': [
    'setupBudget',
    'heroSpMaximum',
    'minArmyPieces',
    'maxArmyPieces',
    'minMajorAndSupportPieces',
    'maxRooks',
    'maxCannons',
    'maxHorses',
    'maxElephants',
    'minSoldiers',
    'maxSoldiers'
  ],
  'Trận đấu': ['turnSeconds', 'actionLimit', 'queueSeconds', 'selectionSeconds'],
  'Xếp hạng': ['eloWindow', 'eloKFactor'],
  'Kinh tế': ['winnerCoinReward', 'drawCoinReward']
};
export function ruleGroups(config: Record<string, number>) {
  const known = new Set(Object.values(groups).flat());
  const other = Object.keys(config).filter((key) => !known.has(key));
  return other.length ? { ...groups, Khác: other } : groups;
}
export function missingOverview(r: Release['release']) {
  const errors: string[] = [];
  if (!r.changelogTitle.trim()) errors.push('Nhập tiêu đề cập nhật.');
  if (!r.changelogBody.trim()) errors.push('Nhập nội dung cập nhật.');
  if (
    !/^\d+(\.\d+){1,3}$/.test(r.minClientVersion) ||
    r.minClientVersion.split('.').some((n) => Number(n) > 2147483647)
  )
    errors.push('Phiên bản trò chơi cần 2 đến 4 số, ví dụ 2.0.0.');
  return errors;
}
export function editCount(row: Release, saved: Release) {
  const r = row.release,
    old = saved.release;
  return (
    Object.keys(r.configuration).filter((k) => r.configuration[k] !== old.configuration[k]).length +
    [
      r.changelogTitle !== old.changelogTitle,
      r.changelogBody !== old.changelogBody,
      r.minClientVersion !== old.minClientVersion,
      !!row.upgradeLamSon !== !!saved.upgradeLamSon
    ].filter(Boolean).length
  );
}
export function pendingPoints(heroes: Release['heroes'], inputs: Record<string, string>) {
  return heroes.filter(
    (h) => inputs[h.id] !== undefined && (!/^\d+$/.test(inputs[h.id]!) || Number(inputs[h.id]) !== h.setupPoints)
  );
}
export function pointChanges(row: Release, current?: Release) {
  const before = new Map(current?.heroes.map((h) => [h.id, h]));
  const after = new Map(row.heroes.map((h) => [h.id, h]));
  return [...new Set([...before.keys(), ...after.keys()])]
    .filter(
      (id) =>
        before.get(id)?.setupPoints !== after.get(id)?.setupPoints ||
        before.get(id)?.isEnabled !== after.get(id)?.isEnabled
    )
    .map((id) => ({ id, before: before.get(id), after: after.get(id) }));
}
export function versionLower(candidate: string, current: string) {
  const left = candidate.split('.').map(Number);
  const right = current.split('.').map(Number);
  for (let i = 0; i < 4; i++) {
    const delta = (left[i] ?? -1) - (right[i] ?? -1);
    if (delta) return delta < 0;
  }
  return false;
}
