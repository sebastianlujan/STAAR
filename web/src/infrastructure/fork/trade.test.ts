import { encodeAbiParameters, keccak256 } from 'viem';
import { describe, expect, it } from 'vitest';
import type { WalletState } from '../../application/ports/wallet';
import { NotEnoughLiquidity } from '../../application/ports/trade';
import { createFakeTrade, BASKET as FAKE_BASKET } from '../../application/testing/fakes';
import { createForkClient } from './client';
import { Revert, createFakeChain } from './testing/fakeChain';
import { PortFailure } from './errors';
import { createPoolKeys } from './poolKey';
import { tradeContract } from './testing/portContracts';
import { ACCOUNT } from './testing/fakeWallet';
import { CONNECTED, TX_HASH as HASH, createRecordingWallet } from './testing/recordingWallet';
import { BASKET, HOOK, NVDA, SPY, USDG, createWorldChain, worldOf } from './testing/world';
import { createTokenReader } from './token';
import { createForkTrade } from './trade';

const STATE_VIEW = '0x0000000000000000000000000000000000000501';
const POOL_ID = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [BASKET, USDG, 0x800000, 60, HOOK]));

const ROUTER = '0x0000000000000000000000000000000000000601';
const PERMIT2 = '0x0000000000000000000000000000000000000602';

type Options = { wallet?: WalletState; approved?: boolean; failAt?: number; claimDeployed?: boolean; quoteRevert?: `0x${string}` };

function build({ wallet = { kind: 'disconnected' }, approved = false, failAt = -1, claimDeployed = false, quoteRevert }: Options = {}) {
  const { wallet: port, sent } = createRecordingWallet(wallet, failAt);
  const world = worldOf({ approved });
  const answer: typeof world.answer = (call) => (quoteRevert && call.functionName === 'quoteExactInputSingle' ? new Revert(quoteRevert) : world.answer(call));
  const client = createForkClient(quoteRevert ? createFakeChain({ ...world, answer }).transport : createWorldChain({ approved }).transport);
  const keys = createPoolKeys(client, HOOK, [{ name: 'TECH', vault: BASKET, hook: HOOK, seat: HOOK, poolId: POOL_ID }]);
  const trade = createForkTrade({ claimDeployed, client, quoter: STATE_VIEW, stateView: STATE_VIEW, router: ROUTER, permit2: PERMIT2, wallet: port, keys, tokenOf: createTokenReader(client) });
  return { trade, sent };
}

tradeContract('fake', createFakeTrade, FAKE_BASKET);
tradeContract('fork', () => build().trade, BASKET);

describe('fork trade', () => {
  it('quotes a sale of the basket against the spot price, from the reference pool', async () => {
    const quote = await build().trade.quote({ basket: BASKET, side: 'sell', amountIn: 100n });
    expect(quote).toMatchObject({ amountOut: 98n, spotAmountOut: 400n, venue: 'referencePool' });
    expect([quote.tokenIn.symbol, quote.tokenOut.symbol]).toEqual(['TECH', 'USDG']);
  });

  it('quotes a purchase with USDG in', async () => {
    const quote = await build().trade.quote({ basket: BASKET, side: 'buy', amountIn: 100n });
    expect([quote.tokenIn.symbol, quote.tokenOut.symbol, quote.spotAmountOut]).toEqual(['USDG', 'TECH', 25n]);
  });

  it('types a size the pool cannot fill, and keeps other quoter reverts generic', async () => {
    const short = `0x6190b2b0${encodeAbiParameters([{ type: 'bytes' }], [`0x7a5ed734${POOL_ID.slice(2)}`]).slice(2)}` as const;
    await expect(build({ quoteRevert: short }).trade.quote({ basket: BASKET, side: 'buy', amountIn: 100n })).rejects.toBeInstanceOf(NotEnoughLiquidity);
    await expect(build({ quoteRevert: '0xdeadbeef' }).trade.quote({ basket: BASKET, side: 'buy', amountIn: 100n })).rejects.toBeInstanceOf(PortFailure);
  });

  it('rejects an empty or oversized amount and never sends a swap', async () => {
    const { trade } = build();
    await expect(trade.quote({ basket: BASKET, side: 'buy', amountIn: 0n })).rejects.toBeInstanceOf(PortFailure);
    await expect(trade.quote({ basket: BASKET, side: 'buy', amountIn: 1n << 128n })).rejects.toBeInstanceOf(PortFailure);
    expect(await trade.swap({ basket: BASKET, side: 'buy', amountIn: 1n }, 0n)).toEqual({ kind: 'unavailable' });
  });

  it('reads the holder balance of the basket token', async () => {
    expect(await build().trade.balanceOf(BASKET, ACCOUNT)).toBe(5n);
  });

  it('reads what the vault owes the holder per leg', async () => {
    const { trade } = build();
    expect([await trade.owedOf(BASKET, SPY, ACCOUNT), await trade.owedOf(BASKET, NVDA, ACCOUNT)]).toEqual([3n, 0n]);
  });

  it('is live for long only with a wallet on the fork chain', () => {
    expect(build().trade.capability('long')).toBe('preview');
    expect(build({ wallet: { kind: 'connected', address: ACCOUNT, onForkChain: false } }).trade.capability('long')).toBe('preview');
    expect(build({ wallet: CONNECTED }).trade.capability('long')).toBe('live');
    expect(build({ wallet: CONNECTED }).trade.capability('mintRedeem')).toBe('live');
  });

  it('approves USDG, then Permit2, then swaps a purchase', async () => {
    const { trade, sent } = build({ wallet: CONNECTED });
    expect(await trade.swap({ basket: BASKET, side: 'buy', amountIn: 100n }, 90n)).toEqual({ kind: 'sent', hash: HASH });
    expect(sent.map((tx) => [tx.to, tx.data.slice(0, 10)])).toEqual([[USDG, '0x095ea7b3'], [PERMIT2, '0x87517c45'], [ROUTER, '0x3593564c']]);
    expect(sent.map((tx) => tx.gasMargin)).toEqual([undefined, undefined, 120_000n]);
  });

  it('forwards the state of every step, approvals included', async () => {
    const { trade } = build({ wallet: CONNECTED });
    const seen: string[] = [];
    await trade.swap({ basket: BASKET, side: 'buy', amountIn: 100n }, 90n, (state) => seen.push(state.kind));
    await trade.mint(BASKET, 3n, (state) => seen.push(state.kind));
    expect(seen).toEqual(Array(6).fill('confirmed'));
  });

  it('only swaps when the basket is sold with approvals in place', async () => {
    const { trade, sent } = build({ wallet: CONNECTED, approved: true });
    await trade.swap({ basket: BASKET, side: 'sell', amountIn: 100n }, 90n);
    expect(sent.map((tx) => tx.to)).toEqual([ROUTER]);
  });

  it('stops at the first failed step and reports its reason', async () => {
    const { trade, sent } = build({ wallet: CONNECTED, failAt: 0 });
    expect(await trade.swap({ basket: BASKET, side: 'buy', amountIn: 100n }, 90n)).toEqual({ kind: 'rejected', error: { kind: 'reverted', reason: 'Nope.' } });
    expect(sent).toHaveLength(1);
  });

  it('approves each leg for the rounded-up need, then mints', async () => {
    const { trade, sent } = build({ wallet: CONNECTED });
    expect(await trade.mint(BASKET, 3n)).toEqual({ kind: 'sent', hash: HASH });
    expect(sent.map((tx) => [tx.to, tx.data.slice(0, 10)])).toEqual([[SPY, '0x095ea7b3'], [NVDA, '0x095ea7b3'], [BASKET, '0x94bf804d']]);
  });

  it('mints without approvals when the legs are covered, and redeems with none', async () => {
    const { trade, sent } = build({ wallet: CONNECTED, approved: true });
    await trade.mint(BASKET, 3n);
    await trade.redeem(BASKET, 3n);
    expect(sent.map((tx) => tx.data.slice(0, 10))).toEqual(['0x94bf804d', '0x7bde82f2']);
  });

  it('claims an owed leg only when the vault deploys claim', async () => {
    expect(build({ wallet: CONNECTED }).trade.capability('claimOwed')).toBe('unavailable');
    expect(await build({ wallet: CONNECTED }).trade.claimOwed(BASKET, SPY)).toEqual({ kind: 'unavailable' });
    const { trade, sent } = build({ wallet: CONNECTED, claimDeployed: true });
    expect(trade.capability('claimOwed')).toBe('live');
    await trade.claimOwed(BASKET, SPY);
    expect(sent.map((tx) => tx.data.slice(0, 10))).toEqual(['0x21c0b342']);
  });
});
