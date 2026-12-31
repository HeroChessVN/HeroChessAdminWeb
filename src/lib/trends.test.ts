import assert from 'node:assert/strict';
import test from 'node:test';
import { dateSpan, sampleLabel, automaticChart, buckets, tickIndexes, total, windowFor } from './trends.ts';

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

test('Chọn một kiểu chung cho các đối tượng đang hiển thị', () => {
  const full = { values: [null, 0, 50, 100, null] };
  const short = { values: [null, 80, 50, null, null] };
  assert.equal(automaticChart([short, short, full]), 'bar');
  assert.equal(automaticChart([full, { values: [0, 0, 0] }]), 'line');
  assert.equal(automaticChart([full, { values: [20, null, 10, 30] }]), 'bar');
  assert.equal(automaticChart([{ values: [null, null] }]), 'bar');
  assert.equal(automaticChart([]), 'bar');
});

test('Đánh giá theo số kết quả hợp lệ, tính cả mốc 10', () => {
  for (const n of [0, 1, 9]) assert.equal(sampleLabel(n), 'Chưa đủ dữ liệu');
  for (const n of [10, 11, 100]) assert.equal(sampleLabel(n), 'Đủ dữ liệu');
});

test('Mốc ngày dùng giờ Việt Nam và không lặp ngày khi chỉ xem một ngày', () => {
  assert.equal(dateSpan('2026-12-01T17:00Z', '2026-12-02T16:59Z'), '02/12/2026');
  assert.equal(dateSpan('2026-12-01T17:00Z', '2026-12-02T17:00Z'), '02/12/2026 – 03/12/2026');
});

test('Nhãn ngày cách đều, đủ mốc khi vừa chỗ', () => {
  assert.deepEqual(tickIndexes(5, 7), [0, 1, 2, 3, 4]);
  assert.deepEqual(tickIndexes(14, 7), [0, 2, 4, 6, 8, 10, 12]);
  assert.deepEqual(tickIndexes(30, 7), [0, 5, 10, 15, 20, 25]);
  assert.deepEqual(tickIndexes(1, 7), [0]);
});
