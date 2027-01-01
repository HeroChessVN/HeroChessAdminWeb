import test from 'node:test';
import assert from 'node:assert/strict';
import { dateRange, matchesLookup, priceDelta, mergeResults, retryPrices } from './adminOperations.ts';
test('Tìm quản trị viên không dấu, phân biệt email trùng tên', () => {
  const accounts = ['a', 'b'].map((id) => ({ type: 'admin', id, name: 'Đỗ Hà', hint: id + '@test.vn' }));
  assert.deepEqual(matchesLookup(accounts, ' HA do b@'), [accounts[1]]);
  assert.equal(matchesLookup(accounts, 'đỗ').length, 2);
});
test('Mốc ngày Việt Nam qua năm mới và xóa khoảng ngày', () => {
  assert.deepEqual(dateRange(7, Date.parse('2026-12-31T17:00:00Z')), {
    from: '2026-12-26T00:00',
    to: '2027-01-01T23:59'
  });
  assert.deepEqual(dateRange(0), { from: '', to: '' });
});
test('Hiển thị chênh lệch từ giá miễn phí, giảm và bằng giá', () => {
  assert.equal(priceDelta('0', '200'), '+200 xu');
  assert.match(priceDelta('400', '200'), /-50%/);
  assert.equal(priceDelta('5', '5'), 'Không đổi');
});
test('Bảo toàn giá cũ và tên khi thử lại, bỏ qua kết quả thiếu', () => {
  const sent = ['a', 'b', 'c'].map((heroId) => ({
    heroId,
    name: 'Tướng ' + heroId,
    before: '10',
    coinPrice: '20'
  }));
  const ok = { heroId: 'a', coinPrice: '20', succeeded: true, errorCode: null, errorMessage: null };
  const rows = mergeResults([], sent, [{ ...ok, heroId: 'b', succeeded: false, errorCode: 'FAILED' }, ok]);
  assert.deepEqual(retryPrices(rows), [{ heroId: 'b', coinPrice: '20' }]);
  const updated = mergeResults(rows, [sent[1]!], [{ ...ok, heroId: 'b' }]);
  assert.deepEqual(retryPrices(updated), []);
  assert.deepEqual(updated[0], rows[0]);
  assert.equal(updated[1]?.before, '10');
  assert.equal(updated[2]?.result.errorCode, 'MISSING_RESULT');
});
