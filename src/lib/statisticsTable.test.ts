import assert from 'node:assert/strict';
import test from 'node:test';
import { compareValues, searchText } from './statisticsTable.ts';

test('search ignores Vietnamese accents, case and surrounding whitespace', () => {
  assert.equal(searchText('  ĐẶNG Thị  '), 'dang thi');
  assert.equal(searchText('AbC123'), 'abc123');
});

test('sort numbers before missing values in either direction', () => {
  const values = [null, 10, 2.5, 0, 100];
  assert.deepEqual(values.slice().sort((a, b) => compareValues(a, b, false)), [0, 2.5, 10, 100, null]);
  assert.deepEqual(values.slice().sort((a, b) => compareValues(a, b, true)), [100, 10, 2.5, 0, null]);
  assert.ok(compareValues('Tướng 2', 'Tướng 10', false) < 0);
  assert.ok(compareValues('D', 'Đ', true) > 0);
});
