import { encodeAbiParameters, keccak256 } from 'viem';
import { describe, expect, it } from 'vitest';
import { BASKET as FAKE_BASKET, createFakePool, createFakeSeat } from '../../application/testing/fakes';
import type { Hex } from '../../domain/types';
import type { BlockTicker } from './blockTicker';
import { createForkClient } from './client';
import { PortFailure } from './errors';
import { createForkPool } from './pool';
import { createPoolKeys } from './poolKey';
import { createForkSeat } from './seat';
import type { ForkStorage } from './storage';
import { ACCOUNT } from './testing/fakeWallet';
import { createRecordingWallet } from './testing/recordingWallet';
import { poolContract, seatContract } from './testing/portContracts';
import { BASKET, HOOK, MANAGER, SQRT_PRICE_X96, TERM_END, USDG, createWorldChain } from './testing/world';
import { createTokenReader } from './token';

const POOL_ID = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [BASKET, USDG, 0x800000, 60, HOOK]));
const ticker: BlockTicker = { onBlock: () => () => undefined, watchHealth: () => () => undefined };
const rent = { amount: 100n, donated: 40n, carry: 0n, lastDrip: 1 };
const storage: ForkStorage = { readRisk: async () => null, readRent: async () => rent };
const baskets = (poolId: Hex) => [{ name: 'TECH', vault: BASKET, hook: HOOK, seat: HOOK, poolId }];
const STATE_VIEW = '0x0000000000000000000000000000000000000501';

function build(poolId: Hex = POOL_ID) {
  const chain = createWorldChain();
  const client = createForkClient(chain.transport);
  const keys = createPoolKeys(client, HOOK, baskets(poolId));
  const tokenOf = createTokenReader(client);
  return {
    requests: chain.requests,
    pool: createForkPool({ client, stateView: STATE_VIEW, positionManager: STATE_VIEW, permit2: STATE_VIEW, wallet: createRecordingWallet().wallet, keys, tokenOf }),
    seat: createForkSeat({ client, seat: HOOK, poolManager: STATE_VIEW, wallet: createRecordingWallet().wallet, keys, storage, ticker }),
  };
}

poolContract('fake', createFakePool, FAKE_BASKET);
poolContract('fork', () => build().pool, BASKET);
seatContract('fake', createFakeSeat, FAKE_BASKET, FAKE_BASKET);
seatContract('fork', () => build().seat, BASKET, MANAGER);

describe('fork pool', () => {
  it('reads the pool through StateView at the derived pool id', async () => {
    const snapshot = await build().pool.readPool(BASKET);
    expect(snapshot).toMatchObject({ poolId: POOL_ID, tickSpacing: 60, sqrtPriceX96: SQRT_PRICE_X96, tick: 1000, liquidity: 5000n });
    expect(snapshot.currencies.map((c) => c.symbol)).toEqual(['TECH', 'USDG']);
  });


  it('does not count cached positions transferred to another owner', async () => {
    const pool = build().pool;
    expect(await pool.readPositions(BASKET, [5n], ACCOUNT)).toHaveLength(1);
    expect(await pool.readPositions(BASKET, [5n], MANAGER)).toEqual([]);
  });

  it('refuses a pool whose id differs from the config', async () => {
    const error = await build(`0x${'1'.repeat(64)}`).pool.readPool(BASKET).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PortFailure);
    expect(error).toMatchObject({ error: { kind: 'invalid', detail: 'pool id mismatch' } });
  });

  it('lists the positions of the basket pool with liquidity and range', async () => {
    expect(await build().pool.readPositions(BASKET, [5n])).toEqual([{ tokenId: 5n, liquidity: 1000n, tickLower: 0, tickUpper: 0 }]);
    expect(await build().pool.readPositions(BASKET, [])).toEqual([]);
  });
});

describe('fork seat', () => {
  it('reads the term, the floors and the rent at one block', async () => {
    const { seat, requests } = build();
    const read = await seat.readSeat(BASKET);
    expect(read).toMatchObject({ manager: MANAGER, auction: null, term: { manager: MANAGER, end: TERM_END }, rent, durations: { auction: 900, term: 86_400 } });
    expect(read.minRent).toHaveLength(12);
    expect(read.minRent[11]).toBe(120_000_000n);
    expect(read.lvrRent).toBe(55_000_000n);
    expect(new Set(requests.filter((r) => r.method === 'eth_call').map((r) => r.params[1]))).toEqual(new Set(['0x10e1']));
  });

  it('reads the refund, the claims on both currencies and the operator flag', async () => {
    expect(await build().seat.readAccount(BASKET, MANAGER)).toEqual({ refund: 25n, claims: [7n, 9n], operatorSet: true });
  });

  it('keeps every write unavailable and the keeper reward off', async () => {
    const { seat } = build();
    expect(await seat.bid(BASKET, 1n)).toEqual({ kind: 'unavailable' });
    expect(await seat.claimFees(USDG, 1n)).toEqual({ kind: 'unavailable' });
    expect(seat.capability('keeperRewards')).toBe('unavailable');
  });
});
