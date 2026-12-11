import test from 'node:test';
import assert from 'node:assert/strict';
import { gameReleaseIssues } from './gameReleases.ts';
test('release validation identifies fields and names heroes without dumping internal JSON', () => {
  assert.deepEqual(gameReleaseIssues({ setupBudget: 'VALUE_OUTSIDE_POLICY' }, { setupBudget: 'Ngân sách SP' }), ['Ngân sách SP: Giá trị nằm ngoài miền hoặc không đúng bước.']);
  const issues = gameReleaseIssues({ errors: { turnSeconds: 'INVALID_POLICY' }, invalidHeroes: ['a'], balanceErrors: ['HERO_TIMING:a'] }, { turnSeconds: 'Thời gian lượt' }, [{ id: 'a', name: 'Quang Trung' }]);
  assert.equal(issues.length, 3); assert.ok(issues[0]?.includes('biên kỹ thuật')); assert.ok(issues[1]?.includes('Quang Trung')); assert.ok(issues[2]?.includes('Quang Trung'));
  assert.deepEqual(gameReleaseIssues(null, {}), []);
});
