import { encodeAbiParameters, keccak256 } from 'viem';
import { describe, expect, it } from 'vitest';
import type { TxRequest, TxState, WalletPort, WalletState } from '../../application/ports/wallet';
import { createFakeTrade, BASKET as FAKE_BASKET } from '../../application/testing/fakes';
import { createForkClient } from './client';
import { PortFailure } from './errors';
import { createPoolKeys } from './poolKey';
import { tradeContract } from './testing/portContracts';
import { ACCOUNT } from './testing/fakeWallet';
import { BASKET, HOOK, USDG, createWorldChain } from './testing/world';
import { createTokenReader } from './token';
import { createForkTrade } from './trade';

const STATE_VIEW = '0x0000000000000000000000000000000000000501';
const POOL_ID = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [BASKET, USDG, 0x800000, 60, HOOK]));

const ROUTER = '0x0000000000000000000000000000000000000601';
const PERMIT2 = '0x0000000000000000000000000000000000000602';
const CONNECTED: WalletState = { kind: 'connected', address: ACCOUNT, onForkChain: true };
const HASH = `0x${'ab'.repeat(32)}` as const;

type Options = { wallet?: WalletState; approved?: boolean; failAt?: number };

function build({ wallet = { kind: 'disconnected' }, approved = false, failAt = -1 }: Options = {}) {
  const sent: TxRequest[] = [];
  const port: WalletPort = {
    state: () => wallet,
    watch: () => () => undefined,
    connect: async () => wallet,
    switchToFork: async () => wallet,
    claimFaucet: async () => ({ kind: 'failed', message: '' }),
    async send(tx): Promise<TxState> {
      sent.push(tx);
      return sent.length - 1 === failAt ? { kind: 'reverted', reason: 'Nope.' } : { kind: 'confirmed', hash: HASH };
    },
  };
  const client = createForkClient(createWorldChain({ approved }).transport);
  const keys = createPoolKeys(client, HOOK, [{ name: 'TECH', vault: BASKET, hook: HOOK, seat: HOOK, poolId: POOL_ID }]);
  const trade = createForkTrade({ client, quoter: STATE_VIEW, stateView: STATE_VIEW, router: ROUTER, permit2: PERMIT2, wallet: port, keys, tokenOf: createTokenReader(client) });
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

  it('rejects an empty or oversized amount and never sends a swap', async () => {
    const { trade } = build();
    await expect(trade.quote({ basket: BASKET, side: 'buy', amountIn: 0n })).rejects.toBeInstanceOf(PortFailure);
    await expect(trade.quote({ basket: BASKET, side: 'buy', amountIn: 1n << 128n })).rejects.toBeInstanceOf(PortFailure);
    expect(await trade.swap({ basket: BASKET, side: 'buy', amountIn: 1n }, 0n)).toEqual({ kind: 'unavailable' });
  });

  it('is live for long only with a wallet on the fork chain', () => {
    expect(build().trade.capability('long')).toBe('preview');
    expect(build({ wallet: { kind: 'connected', address: ACCOUNT, onForkChain: false } }).trade.capability('long')).toBe('preview');
    expect(build({ wallet: CONNECTED }).trade.capability('long')).toBe('live');
    expect(build({ wallet: CONNECTED }).trade.capability('mintRedeem')).toBe('preview');
  });

  it('approves USDG, then Permit2, then swaps a purchase', async () => {
    const { trade, sent } = build({ wallet: CONNECTED });
    expect(await trade.swap({ basket: BASKET, side: 'buy', amountIn: 100n }, 90n)).toEqual({ kind: 'sent', hash: HASH });
    expect(sent.map((tx) => [tx.to, tx.data.slice(0, 10)])).toEqual([[USDG, '0x095ea7b3'], [PERMIT2, '0x87517c45'], [ROUTER, '0x3593564c']]);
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
});
