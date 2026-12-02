import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMirrorFeeds } from '../src/application/use-cases/mirror-feeds.ts';
import { DAY } from '../src/domain/calendar.ts';
import { fakeFeed, fakeMirror, fixedClock, id, memoryLogger, round } from './fakes.ts';

const NOW = 200n * DAY;
const run = (source: ReturnType<typeof fakeFeed>, mirror: ReturnType<typeof fakeMirror>, batchSize = 100) =>
  createMirrorFeeds({
    pairs: [{ name: 'robinhood:SPY', source, mirror }],
    clock: fixedClock(NOW),
    logger: memoryLogger(),
    seedDays: 150n,
    batchSize,
  })();

// One round a day from day 1, phase 1 for days 1..120 and phase 2 after
const daily = fakeFeed(
  Array.from({ length: 199 }, (_, i) => {
    const day = BigInt(i + 1);
    return day <= 120n ? round(1n, day, day * DAY) : round(2n, day - 120n, day * DAY);
  }),
);
const ids = (mirror: ReturnType<typeof fakeMirror>) => mirror.written.flat().map((r) => r.id);

test('backfills the seed window across a phase on the first run, oldest first', async () => {
  const mirror = fakeMirror();
  const [result] = await run(daily, mirror);
  const written = ids(mirror);
  assert.equal(result?.copied, 150);
  assert.equal(written[0], id(1n, 50n));
  assert.equal(written.at(-1), id(2n, 79n));
  assert.ok(written.includes(id(1n, 120n)) && written.includes(id(2n, 1n)));
  assert.deepEqual(written, [...written].sort((a, b) => (a < b ? -1 : 1)));
});

test('copies only rounds after the mirror latest, hopping phases', async () => {
  const mirror = fakeMirror(id(1n, 118n));
  await run(daily, mirror);
  const written = ids(mirror);
  assert.deepEqual(written.slice(0, 4), [id(1n, 119n), id(1n, 120n), id(2n, 1n), id(2n, 2n)]);
  assert.equal(written.at(-1), id(2n, 79n));
});

test('writes nothing when the mirror is current', async () => {
  const mirror = fakeMirror(id(2n, 79n));
  assert.equal((await run(daily, mirror))[0]?.copied, 0);
  assert.deepEqual(mirror.written, []);
});

test('batches writes', async () => {
  const mirror = fakeMirror(id(2n, 54n));
  await run(daily, mirror, 10);
  assert.deepEqual(mirror.written.map((batch) => batch.length), [10, 10, 5]);
});

test('stops at a gap in the source instead of skipping rounds', async () => {
  const gappy = fakeFeed([...daily.rounds.values()].filter((r) => r.id !== id(2n, 70n)));
  const mirror = fakeMirror(id(2n, 60n));
  await run(gappy, mirror);
  assert.equal(ids(mirror).at(-1), id(2n, 69n));
});

test('backfill stops at a gap walking back', async () => {
  const gappy = fakeFeed([...daily.rounds.values()].filter((r) => r.id !== id(2n, 70n)));
  const mirror = fakeMirror();
  await run(gappy, mirror);
  assert.equal(ids(mirror)[0], id(2n, 71n));
});
