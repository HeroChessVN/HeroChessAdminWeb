export interface LamSonTiming {
  enabled: boolean; supportTurns: number | null; cooldownTurns: number | null; maxUses: number | null; error?: string | null;
}

export function describeLamSon(skill?: LamSonTiming | null) {
  if (!skill) return 'Chưa có dữ liệu';
  if (!skill.enabled) return 'Đã tắt';
  const mode = skill.supportTurns == null ? 'Dự báo cũ' : `Hỗ trợ ${skill.supportTurns} lượt chung`;
  return `${mode} · Hồi chiêu ${skill.cooldownTurns ?? 'chưa đặt'} · Số lần dùng ${skill.maxUses ?? 'chưa đặt'}`;
}

export interface SkillTiming {
  id: string; kind: 'team' | 'hero'; code: string; name: string; factionCode: string | null;
  heroes: string[]; timers: { key: string; label: string; value: number | null; min: number; max: number }[];
  revision: string; constraint: string | null;
}
export function timerValues(skill: SkillTiming, input: Record<string, string>): Record<string, number> {
  const result = Object.fromEntries(skill.timers.map(t => {
    const raw = input[t.key] ?? '';
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < t.min || value > t.max)
      throw new Error(`${t.label}: nhập số nguyên từ ${t.min} đến ${t.max}.`);
    return [t.key, value];
  }));
  if (result.supportTurns != null && (result.cooldownTurns ?? 0) <= result.supportTurns)
    throw new Error('Hồi chiêu Lam Sơn phải dài hơn thời gian hiệu lực.');
  return result;
}
