import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSampleReadyDays } from '../src/application/use-cases/sample-ready-days.ts';
import { gridTime } from '../src/domain/calendar.ts';
import { address, fakeFeed, fakeOracle, fixedClock, id, memoryLogger, round } from './fakes.ts';

const MON = 20_500n;
const FRI = MON - 3n;
const market = address(1);
const asset = address(2);

// The market prints once per weekday an hour before the grid; the asset has no round before Monday
const marketFeed = fakeFeed([
  round(1n, 1n, gridTime(FRI) - 3_600n),
  round(1n, 2n, gridTime(MON) - 3_600n),
  round(1n, 3n, gridTime(MON + 1n) - 3_600n),
]);
const assetFeed = fakeFeed([round(1n, 7n, gridTime(MON) - 60n)], id(1n, 7n));
const feeds = new Map([
  [market, marketFeed],
  [asset, assetFeed],
]);

const sampler = (oracle: ReturnType<typeof fakeOracle>, now: bigint, maxDays = 300) =>
  createSampleReadyDays({
    oracle,
    feedSource: (feed) => feeds.get(feed)!,
    clock: fixedClock(now),
    logger: memoryLogger(),
    maxDays,
  });

test('samples every ready day in order with verified hints', async () => {
  const now = gridTime(MON + 1n);
  const oracle = fakeOracle({ feeds: [market, asset], lastRounds: [0n, 0n], next: FRI, now });
  assert.deepEqual(await sampler(oracle, now)(), [FRI, MON, MON + 1n]);
  assert.deepEqual(oracle.samples, [
    [id(1n, 1n), 0n],
    [id(1n, 2n), id(1n, 7n)],
    [id(1n, 3n), id(1n, 7n)],
  ]);
});

test('starts each search at the stored last round', async () => {
  const now = gridTime(MON + 1n);
  const oracle = fakeOracle({ feeds: [market, asset], lastRounds: [id(1n, 2n), id(1n, 7n)], next: MON + 1n, now });
  await sampler(oracle, now)();
  assert.deepEqual(oracle.samples, [[id(1n, 3n), id(1n, 7n)]]);
});

test('a holiday repeats the market last round so the oracle skips the day', async () => {
  const now = gridTime(MON + 2n);
  const oracle = fakeOracle({ feeds: [market, asset], lastRounds: [id(1n, 3n), id(1n, 7n)], next: MON + 2n, now });
  await sampler(oracle, now)();
  assert.deepEqual(oracle.samples, [[id(1n, 3n), id(1n, 7n)]]);
});

test('does nothing when no day is ready and caps the days per run', async () => {
  const now = gridTime(MON + 1n);
  assert.deepEqual(await sampler(fakeOracle({ feeds: [market], lastRounds: [0n], next: null, now }), now)(), []);
  const capped = fakeOracle({ feeds: [market, asset], lastRounds: [0n, 0n], next: FRI, now });
  assert.deepEqual(await sampler(capped, now, 2)(), [FRI, MON]);
});
