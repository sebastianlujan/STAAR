import type { PoolPort } from '../../application/ports/pool';
import type { Address } from '../../domain/types';
import { stateViewAbi } from './abi';
import type { ForkClient } from './client';
import { unavailable } from './errors';
import type { PoolKeys } from './poolKey';
import type { createTokenReader } from './token';

export type PoolDeps = { client: ForkClient; stateView: Address; keys: PoolKeys; tokenOf: ReturnType<typeof createTokenReader> };

export function createForkPool({ client, stateView, keys, tokenOf }: PoolDeps): PoolPort {
  return {
    capability: () => 'preview',
    async readPool(basket) {
      const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
      const { key, poolId } = await keys(basket, blockNumber);
      const read = { address: stateView, abi: stateViewAbi, blockNumber } as const;
      const [slot0, liquidity, currency0, currency1] = await Promise.all([
        client.readContract({ ...read, functionName: 'getSlot0', args: [poolId] }),
        client.readContract({ ...read, functionName: 'getLiquidity', args: [poolId] }),
        tokenOf(key.currency0),
        tokenOf(key.currency1),
      ]);
      return { basket, poolId, currencies: [currency0, currency1], tickSpacing: key.tickSpacing, sqrtPriceX96: slot0[0], tick: slot0[1], liquidity };
    },
    addLiquidity: unavailable,
    removeLiquidity: unavailable,
  };
}
