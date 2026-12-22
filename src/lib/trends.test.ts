import assert from 'node:assert/strict';
import test from 'node:test';
import { buckets, total, windowFor } from './trends.ts';

test('Gộp theo tuần từ thứ Hai và tính tỷ lệ từ tổng số trận', () => {
  const data = [
    { day: '2026-12-06', matches: 1, wins: 0, decided: 1 },
    { day: '2026-12-07', matches: 1, wins: 1, decided: 1 },
    { day: '2026-12-09', matches: 9, wins: 1, decided: 9, draws: 2 }
  ];
  const weekly = buckets(data, 'week');
  assert.deepEqual(weekly.map(p => p.win), [0, 20]);
  assert.equal(weekly[1]?.draws, 2);
  assert.equal(buckets(data, 'day')[2]?.win, null);
  assert.deepEqual(total(weekly), total(buckets(data, 'month')));
});

test('Phân biệt số trận và số đội hình khi cả hai bên cùng chọn', () => {
  const days = [
    { day: '2026-12-01', matches: 1, picks: 2, lineups: 2, wins: 0, decided: 0 },
    { day: '2026-12-02', matches: 1, picks: 1, lineups: 4, wins: 1, decided: 1 }
  ];
  const p = buckets(days, 'month')[0]!;
  assert.equal(p.matches, 2);
  assert.equal(p.pick, 50);
  assert.equal(p.win, 100);
});

test('Mở lịch sử đúng ngày Việt Nam và giới hạn trong khoảng đã lọc', () => {
  const range = { from: '2026-12-01T18:00:00Z', to: '2026-12-03T01:00:00Z' };
  assert.deepEqual(windowFor('2026-12-02', '2026-12-03', range), range);
  assert.equal(windowFor('2026-12-02', '2026-12-02', range).to, '2026-12-02T23:59:59.999999+07:00');
});
