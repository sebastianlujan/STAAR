import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findHint, lastRoundInPhase } from '../src/domain/hints.ts';
import { fakeFeed, id, round } from './fakes.ts';

const read = (feed: ReturnType<typeof fakeFeed>) => (roundId: bigint) => feed.round(roundId);

// Phase 1 rounds 1..50 at t = 1000 + 10r, phase 2 rounds 1..5 at t = 2000 + 10r
const phased = fakeFeed([
  ...Array.from({ length: 50 }, (_, i) => round(1n, BigInt(i + 1), 1_000n + 10n * BigInt(i + 1))),
  ...Array.from({ length: 5 }, (_, i) => round(2n, BigInt(i + 1), 2_000n + 10n * BigInt(i + 1))),
]);

test('finds the largest round at or before the time inside a phase', async () => {
  assert.equal(await findHint(read(phased), 1_375n), id(1n, 37n));
  assert.equal(await findHint(read(phased), 1_370n), id(1n, 37n));
});

test('hops to the next phase when its first round is at or before the time', async () => {
  assert.equal(await findHint(read(phased), 2_031n), id(2n, 3n));
  assert.equal(await findHint(read(phased), 1_999n), id(1n, 50n));
});

test('returns 0 when no round is at or before the time', async () => {
  assert.equal(await findHint(read(phased), 1_009n), 0n);
  assert.equal(await findHint(read(fakeFeed([])), 5_000n), 0n);
});

test('starts from a previous hint with fewer reads', async () => {
  const fresh = fakeFeed([...phased.rounds.values()]);
  await findHint(read(fresh), 1_490n);
  const fromScratch = fresh.reads;
  fresh.reads = 0;
  assert.equal(await findHint(read(fresh), 1_490n, id(1n, 45n)), id(1n, 49n));
  assert.ok(fresh.reads < fromScratch);
});

test('starts at a mirror origin when phase 1 round 1 is missing', async () => {
  const mirror = fakeFeed([round(1n, 40n, 1_400n), round(1n, 41n, 1_410n), round(1n, 42n, 1_420n)], id(1n, 40n));
  assert.equal(await findHint(read(mirror), 1_415n), 0n);
  assert.equal(await findHint(read(mirror), 1_415n, id(1n, 40n)), id(1n, 41n));
  assert.equal(await findHint(read(mirror), 1_399n, id(1n, 40n)), 0n);
});

test('finds the last round of a phase', async () => {
  assert.equal(await lastRoundInPhase(read(phased), id(1n, 1n)), id(1n, 50n));
});
