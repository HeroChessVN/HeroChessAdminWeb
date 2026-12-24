import assert from 'node:assert/strict';
import test from 'node:test';
import { periodQuery, playerBatch } from './analyticsPeriod.ts';

test('time filter uses UTC and exact rolling windows, all leaves bounds unset', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  assert.deepEqual(periodQuery('all', now), {});
  assert.deepEqual(periodQuery('7', now), { from: '2026-11-22T12:00:00.000Z', to: '2026-11-29T12:00:00.000Z' });
  for (const days of ['30','90'] as const) {
    const q = periodQuery(days, now);
    assert.equal(Date.parse(q.to!) - Date.parse(q.from!), Number(days)*86400000);
  }
});

test('player comparison requests bounded batches with one lookahead row', () => {
  assert.deepEqual(playerBatch(new URLSearchParams('playerBatch=2&playerSearch=+A,B+')),
    { offset: 50, limit: 51, player: 'A,B' });
  for (const value of ['0', '-1', '1.5', 'invalid', '9999999999']) {
    assert.equal(playerBatch(new URLSearchParams({ playerBatch: value })).offset, 0);
  }
  assert.equal(playerBatch(new URLSearchParams({ playerSearch: 'x'.repeat(101) })).player.length, 100);
});
