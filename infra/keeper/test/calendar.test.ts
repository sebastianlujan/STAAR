import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayOf, gridTime, isWeekday, maxAge, nextWeekday, readyDays, weekdayFrom } from '../src/domain/calendar.ts';

// 20_500 is a Monday, as in the oracle's Sample test
const MON = 20_500n;
const FRI = MON - 3n;

test('the grid time is 21:05 UTC of the day', () => {
  assert.equal(gridTime(MON), MON * 86_400n + 75_900n);
  assert.equal(dayOf(gridTime(MON)), MON);
});

test('weekdays exclude saturday and sunday', () => {
  assert.deepEqual([0n, 1n, 2n, 3n, 4n, 5n, 6n].map((d) => isWeekday(MON + d)), [true, true, true, true, true, false, false]);
  assert.equal(weekdayFrom(MON - 2n), MON);
  assert.equal(weekdayFrom(MON - 1n), MON);
  assert.equal(nextWeekday(FRI), MON);
});

test('ready days run from the first day to the last grid time at or before now', () => {
  assert.deepEqual(readyDays(FRI, gridTime(MON + 1n)), [FRI, MON, MON + 1n]);
  assert.deepEqual(readyDays(FRI, gridTime(MON + 1n) - 1n), [FRI, MON]);
  assert.deepEqual(readyDays(MON, gridTime(MON) - 1n), []);
});

test('the freeze age is 73h on saturday, sunday and monday and 25h otherwise', () => {
  const hours = (day: bigint) => maxAge(day * 86_400n + 3_600n) / 3_600n;
  assert.deepEqual([FRI, FRI + 1n, FRI + 2n, MON, MON + 1n].map(hours), [25n, 73n, 73n, 73n, 25n]);
});
