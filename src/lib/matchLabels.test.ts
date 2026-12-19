import assert from 'node:assert/strict';
import test from 'node:test';
import { matchLabel } from './matchLabels.ts';

test('Phân biệt nguồn nhận tướng và nguồn xu ban đầu', () => {
  assert.equal(matchLabel('acquisition', 'test'), 'Cấp thử nghiệm');
  assert.equal(matchLabel('acquisition', 'starter'), 'Cấp ban đầu');
  assert.equal(matchLabel('wallet', 'starter'), 'Xu khởi đầu');
});
