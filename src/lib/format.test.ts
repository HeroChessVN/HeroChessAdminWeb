// Vai trò file: Kiểm thử các hàm định dạng và quyền — nơi dễ sai nhất khi bigint và phần trăm.
//
// Chạy: npm test (node --test src/lib/)

import assert from 'node:assert/strict';
import test from 'node:test';
import { vietnamDateTimeInput, vietnamDateTimeIso, formatDateTime, ungroupInteger, maxCoin, validCoin, validHeroPrice, formatDecimal, formatNumber, formatCoin, formatPercent, initials } from './format.ts';
import { canWrite, hasPermission, parsePermissions } from './permissions.ts';

test('Giá Xu giữ đúng giới hạn bigint của máy chủ', () => {
  for (const input of ['', '-1', '1.1', '1e3', String(maxCoin + 1n)]) assert.equal(validCoin(input), false);
  for (const input of ['0', '100', String(maxCoin)]) assert.equal(validCoin(input), true);
});

test('formatCoin giữ nguyên chữ số lớn và nhóm nghìn bằng dấu chấm', () => {
  assert.equal(formatCoin('0'), '0');
  assert.equal(formatCoin('1000'), '1.000');
  assert.equal(formatCoin('-250'), '-250');
  // Trên 2^53: ép Number sẽ mất chính xác.
  assert.equal(formatCoin('9007199254740993'), '9.007.199.254.740.993');
  assert.equal(formatCoin(''), '—');
  assert.equal(formatCoin(null), '—');
});

test('formatPercent dùng thang 0..100 của backend', () => {
  assert.equal(formatPercent(22.22), '22,2%');
  assert.equal(formatPercent(0), '0%');
  assert.equal(formatPercent(100), '100%');
  assert.equal(formatNumber(12480), '12.480');
  assert.equal(formatDecimal(1234.56), '1.234,6');
  assert.equal(formatPercent(1234.5), '1.234,5%');
  assert.equal(formatPercent(null), '—');
});

test('initials lấy chữ cái đầu và cuối', () => {
  assert.equal(initials('Bui Thi Xuan'), 'BX');
  assert.equal(initials('Quang'), 'QU');
  assert.equal(initials('  '), '?');
});

test('parsePermissions: null = chưa xác định → hiện đầy đủ, server mới quyết định', () => {
  assert.equal(hasPermission(parsePermissions(null), 'hero'), true);
  assert.equal(canWrite(parsePermissions(null), 'hero'), true);
});

test('parsePermissions: wildcard mở mọi miền', () => {
  const all = parsePermissions(['*']);
  assert.equal(hasPermission(all, 'hero'), true);
  assert.equal(canWrite(all, 'hero'), true);
});

test('parsePermissions: quyền "read" chỉ mở miền dashboard, không mở miền khác', () => {
  const limited = parsePermissions(['read']);
  assert.equal(hasPermission(limited, 'read'), true);
  assert.equal(hasPermission(limited, 'hero'), false);
  // Backend: key có trong danh sách là được ghi miền đó (HasPermissionAsync) — miền 'read' không có endpoint ghi.
  assert.equal(canWrite(limited, 'read'), true);
  assert.equal(canWrite(limited, 'hero'), false);
});

test('parsePermissions: không có quyền nào thì chặn hết miền', () => {
  const none = parsePermissions([]);
  assert.equal(hasPermission(none, 'hero'), false);
  assert.equal(canWrite(none, 'shop'), false);
});

test('Nhập số nguyên theo cách viết tiếng Việt và giữ chính xác số lớn', () => {
  assert.equal(ungroupInteger('1.234.567'), '1234567');
  assert.equal(ungroupInteger(formatCoin(maxCoin.toString())), maxCoin.toString());
  for (const value of ['1.2', '10,5', '1,000', '1.000,5', '12.34.567']) {
    assert.equal(validCoin(ungroupInteger(value)), false);
  }
});

test('Thời điểm giao dịch theo ngày và giờ Việt Nam', () => {
  assert.equal(formatDateTime('2026-12-31T17:05:00Z'), '00:05 01/01/2027');
});

test('Giờ nhập trong nhật ký và mã quà tặng theo giờ Việt Nam kể cả khi đổi ngày', () => {
  assert.equal(vietnamDateTimeInput(null), '');
  assert.equal(vietnamDateTimeInput('2026-12-31T17:30:00Z'), '2027-01-01T00:30');
  assert.equal(vietnamDateTimeIso('2027-01-01T00:30'), '2026-12-31T17:30:00.000Z');
  assert.throws(() => vietnamDateTimeIso(''));
});

test('Giá tướng tối đa 10.000 xu, không giới hạn số dư ví theo giá bán', () => {
  for (const value of ['0', '10000', '10.000']) assert.ok(validHeroPrice(ungroupInteger(value)));
  for (const value of ['-1', '10001', '10.001', '1,5', '1e3', '']) assert.ok(!validHeroPrice(ungroupInteger(value)));
  assert.ok(validCoin('10001'));
});
