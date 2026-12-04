import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyObservations } from './collect-allocation.mjs';

const time = (day, hour = '20:00:00') => Date.parse(`${day}T${hour}Z`) / 1000;
test('daily collection chooses the last past round, never a future observation', () => {
  const rounds = [{ round: '1', timestamp: time('2026-11-30'), price: 100 },
    { round: '2', timestamp: time('2026-11-30', '22:00:00'), price: 999 },
    { round: '3', timestamp: time('2026-12-01'), price: 101 }];
  const rows = dailyObservations([rounds, rounds], time('2026-11-30'), time('2026-12-01', '22:00:00'));
  assert.deepEqual(rows.map((row) => row.prices[0]), [100, 101]);
  assert.deepEqual(rows.map((row) => row.rounds[0]), ['1', '3']);
});
test('missing or stale legs remain explicit incomplete observations', () => {
  const rounds = [{ round: '1', timestamp: time('2026-11-30'), price: 100 }];
  const rows = dailyObservations([rounds, []], time('2026-11-30'), time('2026-12-02', '22:00:00'));
  assert.equal(rows.length, 3);
  assert.ok(rows.every((row) => !row.complete));
  assert.equal(rows[2].market, null);
});
