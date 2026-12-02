import { decodeFunctionResult, encodeFunctionData } from 'viem';
import type { PoolQuote, TradePort } from '../../application/ports/trade';
import { spotOutOf } from '../../domain/pool';
import type { Address } from '../../domain/types';
import { quoterAbi, stateViewAbi } from './abi';
import type { ForkClient } from './client';
import { PortFailure, unavailable } from './errors';
import type { PoolKeys } from './poolKey';
import type { createTokenReader } from './token';

export type TradeDeps = { client: ForkClient; quoter: Address; stateView: Address; keys: PoolKeys; tokenOf: ReturnType<typeof createTokenReader> };

const MAX_UINT128 = (1n << 128n) - 1n;

export function createForkTrade({ client, quoter, stateView, keys, tokenOf }: TradeDeps): TradePort {
  return {
    capability: () => 'preview',
    async quote({ basket, side, amountIn }): Promise<PoolQuote> {
      if (amountIn <= 0n || amountIn > MAX_UINT128) throw new PortFailure({ kind: 'invalid', detail: 'amount out of range' });
      const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
      const { key, poolId } = await keys(basket, blockNumber);
      const zeroForOne = side === 'sell';
      const data = encodeFunctionData({ abi: quoterAbi, functionName: 'quoteExactInputSingle', args: [{ poolKey: key, zeroForOne, exactAmount: amountIn, hookData: '0x' }] });
      const [quoted, slot0, token0, token1] = await Promise.all([
        client.call({ to: quoter, data, blockNumber }).catch((error: unknown) => {
          throw new PortFailure({ kind: 'reverted', reason: error instanceof Error ? error.message.split('\n')[0] ?? 'reverted' : 'reverted' });
        }),
        client.readContract({ address: stateView, abi: stateViewAbi, functionName: 'getSlot0', args: [poolId], blockNumber }),
        tokenOf(key.currency0),
        tokenOf(key.currency1),
      ]);
      const [amountOut] = decodeFunctionResult({ abi: quoterAbi, functionName: 'quoteExactInputSingle', data: quoted.data ?? '0x' });
      return {
        amountIn,
        amountOut,
        spotAmountOut: spotOutOf(amountIn, slot0[0], zeroForOne),
        tokenIn: zeroForOne ? token0 : token1,
        tokenOut: zeroForOne ? token1 : token0,
        venue: 'referencePool',
      };
    },
    swap: unavailable,
    mint: unavailable,
    redeem: unavailable,
  };
}
