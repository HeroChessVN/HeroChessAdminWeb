import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogInventory, snapshot, compare, spWarnings, type Balance, type Workshop } from './releaseBalance.ts';
import type { AdminSkillDto, AdminHeroDto } from './types.ts';
import type { SkillTiming } from './skillTimings.ts';
const trait = {
  id: 't',
  name: 'Khiên',
  parameters: { cooldownTurns: 7, durationTurns: 4 },
  implementationKey: 'guard'
};
const hero = { id: 'h', name: 'Xe', classCode: 'ROOK', traitId: 't', trait, setupPoints: 9, isEnabled: true };
const skill = {
  id: 's',
  name: 'Rào',
  implementationKey: 'rao',
  isEnabled: true,
  parameters: { durationTurns: 2 },
  cooldownTurns: 9,
  maxUses: 2
};
const live: Balance = { heroes: [hero], skills: [skill], catalogSpAtDraft: { h: 9 } };
const active = snapshot(live);
const workshop: Workshop = { heroes: [{ ...hero, hasModel: true }], traits: [trait] };
const catalog = (data = workshop) =>
  catalogInventory(
    data,
    [skill as unknown as AdminSkillDto],
    [{ kind: 'team', id: 's', timers: [{ key: 'durationTurns', value: 2 }] } as SkillTiming],
    [{ ...hero, factionCodes: [] } as unknown as AdminHeroDto]
  );
test('Khớp snapshot bằng ID và bỏ qua giá bán', () => {
  const rows = compare(active, active, catalog());
  assert.equal(rows.length, 3);
  assert(rows.every((r) => r.state === 'Đồng bộ'));
});
test('Phân biệt chưa nhập, chờ phát hành, chỉnh riêng và danh mục thay đổi lần nữa', () => {
  const copy = structuredClone(live);
  copy.skills[0]!.cooldownTurns = 12;
  const next = snapshot(copy);
  const team = (d: typeof next | null, c: typeof next) => compare(active, d, c).find((r) => r.kind === 'team')!;
  assert.equal(team(null, next).state, 'Chưa đưa vào nháp');
  assert.equal(team(active, next).state, 'Chờ nhập nháp');
  assert.equal(team(next, next).state, 'Chờ phát hành');
  assert.equal(team(next, active).state, 'Nháp khác danh mục');
  assert.equal(team(next, active).draft?.fields['Hồi chiêu'], '12 lượt');
});
test('Đọc thời gian từ tham số nội tại, kỹ năng phe và trường trực tiếp', () => {
  const copy = structuredClone(live);
  copy.heroes[0]!.trait!.parameters.cooldownTurns = 10;
  copy.skills[0]!.parameters = { rootDurationTurns: 4, supportTurns: 5 };
  copy.skills[0]!.maxUses = 3;
  const rows = compare(active, snapshot(copy), null);
  assert.deepEqual(
    rows
      .filter((r) => r.publishedChange)
      .map((r) => r.key)
      .sort(),
    ['hero:h', 'team:s', 'trait:t']
  );
  assert.equal(rows.find((r) => r.kind === 'team')?.draft?.fields['Hiệu lực'], '5 lượt');
});
test('Cảnh báo SP thủ công và tướng không đủ điều kiện nhập', () => {
  const copy = structuredClone(live);
  copy.heroes[0]!.setupPoints = 11;
  assert.deepEqual(spWarnings(copy, catalog()), [{ name: 'Xe', from: 11, to: '9 SP', changed: true }]);
  const disabled = structuredClone(workshop);
  disabled.heroes[0]!.hasModel = false;
  const rows = compare(active, active, catalog(disabled));
  assert.equal(rows.find((r) => r.kind === 'hero')?.state, 'Thiếu mô hình');
  assert.equal(rows.find((r) => r.kind === 'trait')?.state, 'Chưa gán');
  assert.equal(spWarnings(live, catalog(disabled))[0]?.to, 'Không được nhập');
  assert.equal(spWarnings({ ...live, catalogSpAtDraft: null }, null).length, 1);
});
test('Bản đầu tiên, xóa nội tại và dữ liệu thử nghiệm', () => {
  const empty = snapshot({ heroes: [], skills: [{ ...skill, isTestFixture: true }] });
  assert.equal(empty.size, 0);
  assert(compare(null, active, active).every((r) => r.state === 'Chờ phát hành'));
  assert(compare(active, empty, empty).every((r) => r.publishedChange && !r.needsImport));
  assert(compare(active, null, active).every((r) => r.state === 'Đồng bộ'));
});

test('Thay đổi nội tại phản ánh trên tướng, giá bán không làm sai trạng thái', () => {
  const copy = structuredClone(live);
  Object.assign(copy.heroes[0]!, { coinPrice: 999 });
  assert(compare(active, snapshot(copy), active).every((row) => row.state === 'Đồng bộ'));
  copy.heroes[0]!.trait!.parameters.cooldownTurns = 15;
  const row = compare(active, active, snapshot(copy)).find((x) => x.kind === 'hero');
  assert.equal(row?.state, 'Chờ nhập nháp');
  assert.equal(row?.catalog?.fields['Nội tại · Hồi chiêu'], '15 lượt');
});
