import test from 'node:test';
import assert from 'node:assert/strict';
import { gameReleaseIssues, validHeroSp, validateConfiguration } from './gameReleases.ts';
test('[BR-ADM-03] Giới hạn số quân từng hệ', () => {
  const limits = { minimum: 2, maximum: 8, step: 1 };
  const metadata = { technicalLimits: { maxHorses: limits }, eloKFactors: [32] };
  const config = { maxHorses: 6, minSoldiers: 3, maxSoldiers: 9, eloKFactor: 32 };
  const check = (maxHorses: number) => validateConfiguration({ ...config, maxHorses }, metadata.technicalLimits, metadata);
  assert.deepEqual(check(6), {});
  for (const n of [1, 6.5, 9]) assert.equal(check(n).maxHorses, 'VALUE_OUTSIDE_POLICY');
});

test('[BR-ADM-03] Kiểm miền kỹ thuật, bước, hệ số K và quan hệ thưởng Xu', () => {
  const p = { minimum: 0, maximum: 100, step: 1 };
  const policies = { winnerCoinReward: p, drawCoinReward: p, eloKFactor: p };
  const metadata = { technicalLimits: policies, eloKFactors: [16, 32] };
  const values = { winnerCoinReward: 5, drawCoinReward: 5, eloKFactor: 32 };
  assert.deepEqual(validateConfiguration(values, policies, metadata), {});
  assert.deepEqual(validateConfiguration({ ...values, drawCoinReward: 6, eloKFactor: 20 }, policies, metadata),
    { drawCoinReward: 'DRAW_EXCEEDS_WINNER_REWARD', eloKFactor: 'UNSUPPORTED_K_FACTOR' });
  for (const change of [{ maximum: 101 }, { minimum: -1 }, { step: 0 }, { step: 2147483648 }])
    assert.equal(validateConfiguration(values, { ...policies, winnerCoinReward: { ...p, ...change } }, metadata).winnerCoinReward, 'INVALID_POLICY');
  assert.equal(validateConfiguration(values, { ...policies, winnerCoinReward: { ...p, step: 2 } }, metadata).winnerCoinReward, 'VALUE_OUTSIDE_POLICY');
});
test('[BR-ADM-03] SP phụ thuộc hệ quân và mức trần của bản nháp', () => {
  assert.equal(validHeroSp('0', 'GENERAL', 10), true);
  for (const value of ['0', '', '-1', '1.5', '3e0', '9', '1000000']) assert.equal(validHeroSp(value, 'CHARIOT', 8), false);
  assert.equal(validHeroSp('8', 'CHARIOT', 8), true);
});
test('release validation identifies fields and names heroes without dumping internal JSON', () => {
  assert.deepEqual(gameReleaseIssues({ setupBudget: 'VALUE_OUTSIDE_POLICY' }, { setupBudget: 'Giới hạn tổng điểm đội hình' }), ['Giới hạn tổng điểm đội hình: Nhập số trong khoảng cho phép và đúng mức tăng mỗi bước.']);
  const issues = gameReleaseIssues({ errors: { turnSeconds: 'INVALID_POLICY' }, invalidHeroes: ['a'], balanceErrors: ['HERO_TIMING:a'] }, { turnSeconds: 'Thời gian lượt' }, [{ id: 'a', name: 'Quang Trung' }]);
  assert.equal(issues.length, 3); assert.ok(issues[0]?.includes('giới hạn hệ thống')); assert.ok(issues[1]?.includes('Quang Trung')); assert.ok(issues[2]?.includes('Quang Trung'));
  assert.deepEqual(gameReleaseIssues(null, {}), []);
});
