import { classLabel } from './classLabel.ts';
import type { AdminHeroDto, AdminSkillDto } from './types.ts';
import type { SkillTiming } from './skillTimings.ts';

export type Kind = 'team' | 'hero' | 'trait';
type Params = Record<string, unknown>;
type Trait = { id: string; name: string; implementationKey: string; parameters: Params };
type Base = { id: string; name: string; isEnabled: boolean; isTestFixture?: boolean; code?: string };
type Hero = Base & {
  classCode: string;
  setupPoints: number;
  characterId?: string | null;
  traitId?: string | null;
  trait?: Trait | null;
  isStarter?: boolean;
  assetKey?: string | null;
};
type Skill = Base & {
  implementationKey: string;
  parameters: Params;
  cooldownTurns?: number | null;
  maxUses?: number | null;
  factionId?: string | null;
};
export type Balance = {
  heroes: Hero[];
  skills: Skill[];
  factions?: { heroId: string; factionId: string }[];
  factionDefinitions?: { id: string; code: string }[];
  catalogSpAtDraft?: Record<string, number> | null;
};
export type Workshop = {
  heroes: (Hero & { hasModel: boolean })[];
  traits: Trait[];
};
type Entry = { name: string; kind: Kind; fields: Record<string, string>; blocked?: string; sp?: number };
export type Inventory = Map<string, Entry>;
const labels: Record<string, string> = {
  cooldownTurns: 'Hồi chiêu',
  maxUses: 'Số lần sử dụng',
  supportTurns: 'Hiệu lực',
  durationTurns: 'Thời gian tồn tại',
  rootDurationTurns: 'Khóa chân'
};
const timerKeys = Object.keys(labels).filter((k) => k !== 'maxUses' && k !== 'cooldownTurns');
function visible(x: Base) {
  return !x.isTestFixture && !x.code?.startsWith('dev-');
}
function parameters(values: Params) {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([, v]) => v != null)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [labels[k] ?? k, String(v) + (k.endsWith('Turns') ? ' lượt' : '')])
  );
}
function addSkill(map: Inventory, s: Skill) {
  const values: Params = { cooldownTurns: s.cooldownTurns, maxUses: s.maxUses };
  for (const key of timerKeys) values[key] = s.parameters?.[key];
  map.set('team:' + s.id, {
    name: s.name,
    kind: 'team',
    fields: {
      'Trạng thái': s.isEnabled ? 'Bật' : 'Tắt',
      ...parameters(values),
      'Cơ chế': s.implementationKey,
      Phe: s.factionId ?? 'Chung'
    }
  });
}
function addTrait(map: Inventory, t: Trait, heroNames: string[]) {
  map.set('trait:' + t.id, {
    kind: 'trait',
    name: t.name,
    fields: {
      ...parameters(t.parameters ?? {}),
      Tướng: heroNames.sort().join(', ') || 'Chưa gán',
      'Cơ chế': t.implementationKey
    },
    blocked: heroNames.length ? undefined : 'Chưa gán'
  });
}
function addHero(map: Inventory, h: Hero, trait: Trait | undefined, factions: string[], blocked?: string) {
  map.set('hero:' + h.id, {
    name: h.name,
    kind: 'hero',
    sp: h.setupPoints,
    blocked,
    fields: {
      SP: String(h.setupPoints),
      'Hệ quân': classLabel(h.classCode),
      'Nội tại': trait?.name ?? (h.traitId ? 'Thiếu dữ liệu' : 'Không có'),
      Phe: factions.sort().join(', ') || 'Không có',
      'Khởi đầu': h.isStarter ? 'Có' : 'Không',
      'Mô hình': h.assetKey ?? '—',
      'Nhân vật': h.characterId ?? '—',
      'Mã nội tại': h.traitId ?? '—',
      ...(trait
        ? {
            'Cơ chế nội tại': trait.implementationKey,
            ...Object.fromEntries(
              Object.entries(parameters(trait.parameters ?? {})).map(([k, v]) => ['Nội tại · ' + k, v])
            )
          }
        : {}),
      'Trạng thái': h.isEnabled ? 'Bật' : 'Tắt'
    }
  });
}
export function snapshot(data: Balance) {
  const map: Inventory = new Map();
  const codes = new Map(data.factionDefinitions?.map((f) => [f.id, f.code]));
  const heroes = data.heroes.filter(visible);
  for (const s of data.skills.filter(visible)) addSkill(map, s);
  for (const h of heroes) {
    const factions =
      data.factions?.filter((f) => f.heroId === h.id).map((f) => codes.get(f.factionId) ?? f.factionId) ?? [];
    addHero(map, h, h.trait ?? undefined, factions);
    if (h.trait)
      addTrait(
        map,
        h.trait,
        heroes.filter((x) => x.traitId === h.trait!.id).map((x) => x.name)
      );
  }
  return map;
}
export function catalogInventory(
  workshop: Workshop,
  skills: AdminSkillDto[],
  timings: SkillTiming[],
  heroes: AdminHeroDto[]
) {
  const map: Inventory = new Map();
  const details = new Map(heroes.map((h) => [h.id, h]));
  const traits = new Map(workshop.traits.map((t) => [t.id, t]));
  const teams = new Map(skills.map((s) => [s.id, s]));
  for (const t of timings.filter((t) => t.kind === 'team')) {
    const s = teams.get(t.id);
    if (!s) throw new Error('Thiếu thông tin kỹ năng ' + t.name + '. Hãy tải lại danh mục.');
    // /admin/skills có thể trả mặc định Lam Sơn cho bản cũ. Giữ giá trị thật của trình sửa thời gian.
    const timers = new Map(t.timers.map((x) => [x.key, x.value]));
    addSkill(map, {
      ...s,
      cooldownTurns: timers.has('cooldownTurns') ? timers.get('cooldownTurns') : s.cooldownTurns,
      maxUses: timers.has('maxUses') ? timers.get('maxUses') : s.maxUses,
      parameters: Object.fromEntries(timers)
    });
  }
  for (const h of workshop.heroes) {
    const detail = details.get(h.id);
    if (!detail) throw new Error('Thiếu thông tin tướng ' + h.name + '. Hãy tải lại danh mục.');
    addHero(
      map,
      { ...detail, ...h },
      traits.get(h.traitId ?? ''),
      [...detail.factionCodes],
      !h.isEnabled ? 'Đã tắt' : !h.hasModel ? 'Thiếu mô hình' : undefined
    );
  }
  for (const t of workshop.traits)
    addTrait(
      map,
      t,
      workshop.heroes.filter((h) => h.traitId === t.id && h.hasModel && h.isEnabled).map((h) => h.name)
    );
  return map;
}

export const kinds = { team: 'Kỹ năng', hero: 'Tướng & SP', trait: 'Nội tại' };
function equal(a?: Entry, b?: Entry) {
  if (!a || !b) return a === b;
  return (
    a.name === b.name &&
    Object.keys(a.fields).length === Object.keys(b.fields).length &&
    Object.entries(a.fields).every(([k, v]) => v === b.fields[k])
  );
}
export function compare(live: Inventory | null, draft: Inventory | null, catalog: Inventory | null) {
  const keys = new Set([...(live?.keys() ?? []), ...(draft?.keys() ?? []), ...(catalog?.keys() ?? [])]);
  return [...keys]
    .map((key) => {
      const a = live?.get(key),
        b = draft?.get(key),
        c = catalog?.get(key);
      const target = c?.blocked ? undefined : c;
      const item = (c ?? b ?? a)!;
      const publishedChange = !!draft && !equal(a, b);
      const needsImport = !!catalog && !equal(target, draft ? b : a);
      let state = 'Đồng bộ';
      if (!catalog) state = publishedChange ? 'Khác bản đang chạy' : 'Không đổi';
      else if (c?.blocked) state = c.blocked;
      else if (needsImport && publishedChange) state = 'Nháp khác danh mục';
      else if (needsImport && draft) state = 'Chờ nhập nháp';
      else if (publishedChange) state = 'Chờ phát hành';
      else if (!live) state = 'Chưa phát hành';
      else if (needsImport) state = 'Chưa đưa vào nháp';
      return {
        key,
        kind: item.kind,
        name: item.name,
        live: a,
        draft: b,
        catalog: c,
        publishedChange,
        needsImport,
        state
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
export type Comparison = ReturnType<typeof compare>[number];
export function spWarnings(data: Balance, catalog: Inventory | null) {
  return data.heroes.filter(visible).flatMap((h) => {
    const entry = catalog?.get('hero:' + h.id);
    const baseline = data.catalogSpAtDraft?.[h.id];
    const changed = baseline != null && baseline !== h.setupPoints;
    if (!changed && (catalog ? entry && !entry.blocked && entry.sp === h.setupPoints : baseline != null))
      return [];
    return [
      {
        name: h.name,
        from: h.setupPoints,
        to: catalog ? (entry && !entry.blocked ? entry.sp + ' SP' : 'Không được nhập') : 'Chưa đối chiếu',
        changed
      }
    ];
  });
}
