import { describe, expect, it } from 'vitest';
import type { Address } from '../../domain/types';
import { feedAbi } from './abi';
import { createForkClient } from './client';
import { createRoundCache, walkRounds, type RoundCache } from './rounds';
import { REVERT, createFakeChain } from './testing/fakeChain';

const FEED: Address = '0x0000000000000000000000000000000000000f01';
const PHASE = 1n << 64n;
const LATEST = 10n;
const stamp = (n: bigint) => 1000n + 100n * n;

function setup(failAt?: bigint) {
  const asked: bigint[] = [];
  const chain = createFakeChain({
    abis: [feedAbi],
    block: () => ({ number: 7n, timestamp: 1n }),
    answer: ({ functionName, args }) => {
      if (functionName === 'decimals') return 8;
      const id = functionName === 'latestRoundData' ? PHASE | LATEST : (args[0] as bigint);
      if (functionName === 'getRoundData') asked.push(id);
      if (id === failAt) return REVERT;
      const n = id & (PHASE - 1n);
      return [id, 100n + n, stamp(n), stamp(n), id];
    },
  });
  return { client: createForkClient(chain.transport), asked };
}
const walk = (client: ReturnType<typeof setup>['client'], options: Partial<Parameters<typeof walkRounds>[0]> & { from: number }, cache: RoundCache = createRoundCache()) =>
  walkRounds({ client, feed: FEED, blockNumber: 7n, cache, ...options });

describe('round walk', () => {
  it('stops at the window and keeps the first round before it as the opening price', async () => {
    const { client, asked } = setup();
    const { rounds, truncated } = await walk(client, { from: Number(stamp(5n)) + 1, batch: 3, lanes: 1 });
    expect(truncated).toBe(false);
    expect(rounds.map((r) => r.t)).toEqual([5, 6, 7, 8, 9, 10].map((n) => Number(stamp(BigInt(n)))));
    expect(rounds[0]?.priceWad).toBe(105n * 10n ** 10n);
    expect(asked).toHaveLength(6);
  });

  it('stops at the start of the phase and says the history is cut', async () => {
    const { client } = setup();
    const { rounds, truncated } = await walk(client, { from: 0 });
    expect(rounds).toHaveLength(10);
    expect(truncated).toBe(true);
  });

  it('stops at the cap', async () => {
    const { client } = setup();
    const { rounds, truncated } = await walk(client, { from: 0, cap: 4, batch: 3 });
    expect(rounds).toHaveLength(4);
    expect(truncated).toBe(true);
  });

  it('ends the walk on a failed read', async () => {
    const { client } = setup(PHASE | 7n);
    const { rounds, truncated } = await walk(client, { from: 0, batch: 5 });
    expect(rounds.map((r) => r.t)).toEqual([8, 9, 10].map((n) => Number(stamp(BigInt(n)))));
    expect(truncated).toBe(true);
  });

  it('serves a later range from the rounds an earlier walk already read', async () => {
    const { client, asked } = setup();
    const cache = createRoundCache();
    await walk(client, { from: Number(stamp(8n)) + 1, batch: 2, lanes: 1 }, cache);
    const before = asked.length;
    const { rounds } = await walk(client, { from: Number(stamp(6n)) + 1, batch: 2, lanes: 1 }, cache);
    expect(rounds.map((r) => r.t)).toEqual([6, 7, 8, 9, 10].map((n) => Number(stamp(BigInt(n)))));
    expect(asked.slice(before)).toEqual([PHASE | 7n, PHASE | 6n]);
  });

  it('samples every nth round on a fixed grid', async () => {
    const { client, asked } = setup();
    const { rounds } = await walk(client, { from: 0, stride: 4 });
    expect(asked.map((id) => id & (PHASE - 1n))).toEqual([8n, 4n]);
    expect(rounds).toHaveLength(3);
  });

  it('stops on an aborted signal and reports progress while walking', async () => {
    const { client } = setup();
    const controller = new AbortController();
    const seen: number[] = [];
    const run = walk(client, { from: 0, batch: 2, lanes: 1, signal: controller.signal, onProgress: (w) => { seen.push(w.rounds.length); controller.abort(); } });
    await expect(run).rejects.toThrow();
    expect(seen).toEqual([3]);
  });
});
