import { describe, expect, it } from 'vitest';
import type { Address } from '../../domain/types';
import { feedAbi } from './abi';
import { createForkClient } from './client';
import { walkRounds } from './rounds';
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
const walk = (client: ReturnType<typeof setup>['client'], options: { from: number; cap?: number; batch?: number }) => walkRounds({ client, feed: FEED, blockNumber: 7n, ...options });

describe('round walk', () => {
  it('stops at the window and keeps the first round before it as the opening price', async () => {
    const { client, asked } = setup();
    const { rounds, truncated } = await walk(client, { from: Number(stamp(5n)) + 1, batch: 3 });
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
});
