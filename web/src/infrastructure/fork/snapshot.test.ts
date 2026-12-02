import { describe, expect, it } from 'vitest';
import type { Address } from '../../domain/types';
import { WAD } from '../../domain/wad';
import { feedAbi, hookAbi, oracleAbi, tokenAbi, vaultAbi } from './abi';
import { createForkClient } from './client';
import { createForkSnapshot } from './snapshot';
import { REVERT, createFakeChain, type Call } from './testing/fakeChain';

const addr = (n: number): Address => `0x${n.toString(16).padStart(40, '0')}`;
const [BASKET, ORACLE, HOOK, SPY, NVDA, SPY_FEED] = [addr(0xb01), addr(0x0c1), addr(0x401), addr(0xa01), addr(0xa02), addr(0xf01)];
const FEES = [100, 100, 100, 100, 127, 173, 233, 310, 398, 608, 1004, 1500];
const BLOCK = 4321n;

function answer({ to, functionName, args }: Call): unknown {
  switch (functionName) {
    case 'legs':
      return [[SPY, NVDA], [WAD, 2n * WAD]];
    case 'symbol':
      return to === SPY ? 'SPY' : REVERT;
    case 'feedOf':
      return args[0] === SPY ? SPY_FEED : addr(0);
    case 'moments':
      return [10n, -5n, 7n];
    case 'paused':
      return false;
    case 'oraclePaused':
      return to === NVDA ? REVERT : true;
    case 'assetState':
      return { lastRound: 9n, samples: 40, lastPrice: 500n * WAD, variance: 1n, covariance: 1n };
    case 'latestRoundData':
      return [1n, 500n, 0n, 1_796_000_000n, 1n];
    case 'riskOf':
      return [7, false];
    case 'basketSigma':
      return REVERT;
    case 'marketVariance':
      return 3n;
    case 'marketState':
      return { lastRound: 0n, samples: 31, lastPrice: 0n, variance: 0n, covariance: 0n };
    case 'lastDay':
      return 20_400;
    case 'feeByNotch':
      return FEES[Number(args[0])];
    default:
      throw new Error(`unexpected ${functionName}`);
  }
}

function setup() {
  const chain = createFakeChain({ abis: [hookAbi, oracleAbi, vaultAbi, tokenAbi, feedAbi], block: () => ({ number: BLOCK, timestamp: 1_796_000_100n }), answer });
  const snapshot = createForkSnapshot({ client: createForkClient(chain.transport), hook: HOOK, oracle: ORACLE });
  return { snapshot, requests: chain.requests };
}

describe('fork snapshot', () => {
  it('reads one basket the way the grade card does', async () => {
    const read = await setup().snapshot.read(BASKET);
    expect(read).toMatchObject({ block: BLOCK, now: 1_796_000_100, onchain: { notch: 7, frozen: false }, sigma: null, marketSamples: 31, lastDay: 20_400, fees: FEES });
    expect(read.legs[0]).toMatchObject({ symbol: 'SPY', feed: SPY_FEED, units: WAD, samples: 40, beta: -5n, idio: 7n, paused: false, oraclePaused: true, updatedAt: 1_796_000_000 });
    expect(read.legs[1]).toMatchObject({ feed: null, samples: 0, lastPrice: 0n, oraclePaused: null, updatedAt: null });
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
    const chain = createFakeChain({ abis: [hookAbi, oracleAbi, vaultAbi, tokenAbi, feedAbi], block: () => ({ number: BLOCK, timestamp: 1n }), answer: (call) => (asked.push(call.functionName), answer(call)) });
    const snapshot = createForkSnapshot({ client: createForkClient(chain.transport), hook: HOOK, oracle: ORACLE });
    await snapshot.read(BASKET);
    await snapshot.read(BASKET);
    expect(asked.filter((name) => name === 'legs' || name === 'symbol' || name === 'feedOf')).toHaveLength(5);
  });
});
