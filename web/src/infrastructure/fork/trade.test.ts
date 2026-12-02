import { encodeAbiParameters, keccak256 } from 'viem';
import { describe, expect, it } from 'vitest';
import { createFakeTrade, BASKET as FAKE_BASKET } from '../../application/testing/fakes';
import { createForkClient } from './client';
import { PortFailure } from './errors';
import { createPoolKeys } from './poolKey';
import { tradeContract } from './testing/portContracts';
import { BASKET, HOOK, USDG, createWorldChain } from './testing/world';
import { createTokenReader } from './token';
import { createForkTrade } from './trade';

const STATE_VIEW = '0x0000000000000000000000000000000000000501';
const POOL_ID = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [BASKET, USDG, 0x800000, 60, HOOK]));

function build() {
  const client = createForkClient(createWorldChain().transport);
  const keys = createPoolKeys(client, HOOK, [{ name: 'TECH', vault: BASKET, hook: HOOK, seat: HOOK, poolId: POOL_ID }]);
  return createForkTrade({ client, quoter: STATE_VIEW, stateView: STATE_VIEW, keys, tokenOf: createTokenReader(client) });
}

tradeContract('fake', createFakeTrade, FAKE_BASKET);
tradeContract('fork', build, BASKET);

describe('fork trade', () => {
  it('quotes a sale of the basket against the spot price, from the reference pool', async () => {
    const quote = await build().quote({ basket: BASKET, side: 'sell', amountIn: 100n });
    expect(quote).toMatchObject({ amountOut: 98n, spotAmountOut: 400n, venue: 'referencePool' });
    expect([quote.tokenIn.symbol, quote.tokenOut.symbol]).toEqual(['TECH', 'USDG']);
  });

  it('quotes a purchase with USDG in', async () => {
    const quote = await build().quote({ basket: BASKET, side: 'buy', amountIn: 100n });
    expect([quote.tokenIn.symbol, quote.tokenOut.symbol, quote.spotAmountOut]).toEqual(['USDG', 'TECH', 25n]);
  });

  it('rejects an empty or oversized amount and never sends a swap', async () => {
    const trade = build();
    await expect(trade.quote({ basket: BASKET, side: 'buy', amountIn: 0n })).rejects.toBeInstanceOf(PortFailure);
    await expect(trade.quote({ basket: BASKET, side: 'buy', amountIn: 1n << 128n })).rejects.toBeInstanceOf(PortFailure);
    expect(await trade.swap({ basket: BASKET, side: 'buy', amountIn: 1n }, 0n)).toEqual({ kind: 'unavailable' });
  });
});
