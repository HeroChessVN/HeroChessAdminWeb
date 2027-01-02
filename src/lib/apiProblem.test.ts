import test from 'node:test';
import assert from 'node:assert/strict';
import { apiProblem, loadTitle } from './apiProblem.ts';

test('Ưu tiên mã tra cứu backend, giữ lỗi theo trường', () => {
  const details = { errors: { hero: 'RULE' } };
  const result = apiProblem(
    { code: 'INVALID', message: 'Lỗi', details, requestId: '0HU:000001', traceId: 'trace' },
    new Headers({ 'X-Request-Id': 'other' })
  );
  assert.equal(result.requestId, '0HU:000001');
  assert.equal(result.details, details);
  assert.equal(result.code, 'INVALID');
});
test('Đọc ProblemDetails, traceId và header khi không có JSON', () => {
  const errors = { email: ['invalid'] };
  const result = apiProblem({ errors, title: 'Error', detail: 'Check', traceId: '00-123-ab' }, new Headers());
  assert.deepEqual(result.details, { errors });
  assert.equal(result.message, 'Check');
  assert.equal(result.requestId, '00-123-ab');
  assert.equal(apiProblem(null, new Headers({ 'x-request-id': 'req-12' })).requestId, 'req-12');
});
test('Không tạo mã giả từ chuỗi lỗi hay dữ liệu sai kiểu', () => {
  for (const value of [undefined, null, 1, 'INTERNAL_ERROR', { requestId: 'bad id', message: {}, code: 12 }]) {
    const data = apiProblem(value, new Headers());
    assert.equal(data.requestId, undefined);
    assert.equal(data.message, undefined);
    assert.equal(data.code, null);
  }
});
test('Tiêu đề lỗi không lộ truy vấn hay ID tài khoản', () => {
  assert.equal(loadTitle('/admin/players/123?email=abc'), 'Không tải được thông tin người chơi');
  assert.equal(loadTitle('/admin/game-releases/123/balance'), 'Không tải được danh mục của phiên bản');
  assert.equal(loadTitle('/admin/foo'), undefined);
});
