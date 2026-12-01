export interface SkillTiming {
  id: string; kind: 'team' | 'hero'; code: string; name: string; factionCode: string | null;
  heroes: string[]; timers: { key: string; label: string; value: number | null; min: number; max: number }[];
  revision: string; constraint: string | null;
}
export function timerValues(skill: SkillTiming, input: Record<string, string>): Record<string, number> {
  return Object.fromEntries(skill.timers.map(t => {
    const raw = input[t.key] ?? '';
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < t.min || value > t.max)
      throw new Error(`${t.label}: nhập số nguyên từ ${t.min} đến ${t.max}.`);
    return [t.key, value];
  }));
}
