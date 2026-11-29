import assert from 'node:assert/strict';
import test from 'node:test';
import { periodQuery } from './analyticsPeriod.ts';

test('time filter uses UTC and exact rolling windows, all leaves bounds unset', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  assert.deepEqual(periodQuery('all', now), {});
  assert.deepEqual(periodQuery('7', now), { from: '2026-11-22T12:00:00.000Z', to: '2026-11-29T12:00:00.000Z' });
  for (const days of ['30','90'] as const) {
    const q = periodQuery(days, now);
    assert.equal(Date.parse(q.to!) - Date.parse(q.from!), Number(days)*86400000);
  }
});
