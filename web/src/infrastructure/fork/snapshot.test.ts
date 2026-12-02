import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { createForkClient } from './client';
import { createForkSnapshot } from './snapshot';
import { createFakeChain } from './testing/fakeChain';
import { BASKET, BLOCK, FEES, HOOK, NVDA, NOW, ORACLE, SPY_FEED, createWorldChain, worldAnswer, worldOf, type WorldOptions } from './testing/world';

const setup = (options: WorldOptions = {}) => {
  const chain = createWorldChain(options);
  return { snapshot: createForkSnapshot({ client: createForkClient(chain.transport), hook: HOOK, oracle: ORACLE }), requests: chain.requests };
};

describe('fork snapshot', () => {
  it('reads one basket the way the grade card does', async () => {
    const read = await setup({ unregistered: NVDA }).snapshot.read(BASKET);
    expect(read).toMatchObject({ block: BLOCK, now: Number(NOW), onchain: { notch: 7, frozen: false }, sigma: null, marketSamples: 31, lastDay: 20_400, fees: FEES });
    expect(read.legs[0]).toMatchObject({ symbol: 'SPY', feed: SPY_FEED, units: WAD, samples: 40, beta: -5n, idio: 7n, paused: false, oraclePaused: true, updatedAt: Number(NOW - 900n), priceWad: 500n * WAD });
    expect(read.legs[1]).toMatchObject({ feed: null, samples: 0, lastPrice: 0n, oraclePaused: null, updatedAt: null, priceWad: null });
  });

  it('pins every contract read to one block and never asks for logs', async () => {
    const { snapshot, requests } = setup();
    await snapshot.read(BASKET);
    const blocks = new Set(requests.filter((r) => r.method === 'eth_call').map((r) => r.params[1]));
    expect(blocks).toEqual(new Set(['0x10e1']));
    expect(requests.some((r) => r.method === 'eth_getLogs')).toBe(false);
  });

  it('reads the static leg data once per basket', async () => {
    const asked: string[] = [];
    const answer = worldAnswer();
    const chain = createFakeChain({ ...worldOf(), answer: (call) => (asked.push(call.functionName), answer(call)) });
    const snapshot = createForkSnapshot({ client: createForkClient(chain.transport), hook: HOOK, oracle: ORACLE });
    await snapshot.read(BASKET);
    await snapshot.read(BASKET);
    expect(asked.filter((name) => name === 'legs' || name === 'symbol' || name === 'feedOf')).toHaveLength(5);
  });
});
