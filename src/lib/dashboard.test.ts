import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyTotals, pendingChanges } from './dashboard.ts';
import { compare, type Inventory } from './releaseBalance.ts';

test('Cộng xu theo giờ không mất chính xác khi vượt giới hạn số nguyên JS', () => {
  assert.deepEqual(
    dailyTotals([
      { newPlayers: 1, coinSpent: '9007199254740993' },
      { newPlayers: 2, coinSpent: '12' }
    ]),
    { newPlayers: 3, spent: 9007199254741005n }
  );
});
test('Phân biệt thiếu dữ liệu hoạt động với tổng bằng 0', () => {
  assert.equal(dailyTotals([]), null);
  assert.deepEqual(dailyTotals([{ newPlayers: 0, coinSpent: '0' }]), { newPlayers: 0, spent: 0n });
});
test('Đối chiếu với bản đang chạy, tách tướng thiếu mô hình, bỏ qua mục bị chặn và mục không đổi', () => {
  const base = { name: 'A', kind: 'hero' as const, fields: {} };
  const live: Inventory = new Map([
    ['same', base],
    ['missing', base],
    ['changed', base]
  ]);
  const catalog: Inventory = new Map([
    ['same', base],
    ['missing', { ...base, blocked: 'Thiếu mô hình' }],
    ['changed', { ...base, fields: { sp: '2' } }],
    ['off', { ...base, blocked: 'Đã tắt' }],
    ['skill', { ...base, kind: 'team' }],
    ['trait', { ...base, kind: 'trait' }],
    ['unassigned', { ...base, kind: 'trait', blocked: 'Chưa gán' }]
  ]);
  assert.deepEqual(pendingChanges(compare(live, null, catalog)), { heroes: 1, missing: 1, skills: 2 });
});
