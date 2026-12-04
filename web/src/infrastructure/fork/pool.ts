import type { TxResult } from '../../application/ports/capability';
import type { LiquidityOrder, PoolPort } from '../../application/ports/pool';
import type { WalletPort } from '../../application/ports/wallet';
import { liquidityForAmounts, mintedTokenId, positionRange } from '../../domain/liquidity';
import type { Address, Hex } from '../../domain/types';
import { positionsAbi, stateViewAbi } from './abi';
import { planApprovals } from './approvals';
import { lower, orNull, type ForkClient } from './client';
import { encodeBurnPosition, encodeDecreaseLiquidity, encodeMintPosition } from './encode/uniswap';
import type { PoolKey, PoolKeys } from './poolKey';
import { guarded, signerOf, withRentMargin } from './sendPlan';
import type { createTokenReader } from './token';

export type PoolDeps = { client: ForkClient; stateView: Address; positionManager: Address; permit2: Address; wallet: WalletPort; keys: PoolKeys; tokenOf: ReturnType<typeof createTokenReader> };

const DEADLINE_TTL = 1200n;
const MAX_TICK = 887_272;
const samePool = (a: PoolKey, b: PoolKey): boolean => lower(a.currency0) === lower(b.currency0) && lower(a.currency1) === lower(b.currency1) && lower(a.hooks) === lower(b.hooks);
const invalid = (detail: string): TxResult => ({ kind: 'rejected', error: { kind: 'invalid', detail } });

export function createForkPool({ client, stateView, positionManager, permit2, wallet, keys, tokenOf }: PoolDeps): PoolPort {
  return {
    capability: () => (signerOf(wallet) === null ? 'preview' : 'live'),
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
    addLiquidity: ({ basket, tickLower, tickUpper, amount0Max, amount1Max }: LiquidityOrder, onState) =>
      guarded(wallet, async (user) => {
        const { number: blockNumber, timestamp: now } = await client.getBlock({ blockTag: 'latest' });
        const { key, poolId } = await keys(basket, blockNumber);
        const aligned = (tick: number) => tick % key.tickSpacing === 0 && Math.abs(tick) <= MAX_TICK;
        if (tickLower >= tickUpper || !aligned(tickLower) || !aligned(tickUpper)) return invalid('ticks must be ordered multiples of the tick spacing');
        const [sqrtPriceX96] = await client.readContract({ address: stateView, abi: stateViewAbi, functionName: 'getSlot0', args: [poolId], blockNumber });
        const liquidity = liquidityForAmounts(sqrtPriceX96, tickLower, tickUpper, amount0Max, amount1Max);
        if (liquidity === 0n) return invalid('the amounts are too small for this range');
        const funds = [
          { token: key.currency0, amount: amount0Max, viaErc20: false },
          { token: key.currency1, amount: amount1Max, viaErc20: true },
        ].filter((fund) => fund.amount > 0n);
        const approvals = await planApprovals({ client, permit2, spender: positionManager, user, funds, blockNumber, now });
        const mint = encodeMintPosition({ positionManager, key, tickLower, tickUpper, liquidity, amount0Max, amount1Max, owner: user, deadline: now + DEADLINE_TTL });
        return [...approvals, withRentMargin(mint)];
      }, onState),
    // minimums stay zero so an exit never fails on price movement, even while the grade is frozen
    removeLiquidity: (tokenId, liquidity, onState) =>
      guarded(wallet, async (user) => {
        const { number: blockNumber, timestamp: now } = await client.getBlock({ blockTag: 'latest' });
        const read = { address: positionManager, abi: positionsAbi, blockNumber } as const;
        const [[key], held] = await Promise.all([
          client.readContract({ ...read, functionName: 'getPoolAndPositionInfo', args: [tokenId] }),
          client.readContract({ ...read, functionName: 'getPositionLiquidity', args: [tokenId] }),
        ]);
        const exit = { positionManager, key, tokenId, amount0Min: 0n, amount1Min: 0n, recipient: user, deadline: now + DEADLINE_TTL };
        const call = liquidity >= held ? encodeBurnPosition(exit) : encodeDecreaseLiquidity({ ...exit, liquidity });
        return [withRentMargin(call)];
      }, onState),
    mintedPosition: async (hash: Hex) => mintedTokenId((await client.getTransactionReceipt({ hash })).logs, positionManager),
    async readPositions(basket, tokenIds, owner) {
      const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
      const { key: pool } = await keys(basket, blockNumber);
      const read = { address: positionManager, abi: positionsAbi, blockNumber } as const;
      const found = await Promise.all(
        tokenIds.map(async (tokenId) => {
          const [positionOwner, info, liquidity] = await Promise.all([owner ? orNull(client.readContract({ ...read, functionName: 'ownerOf', args: [tokenId] })) : Promise.resolve(null), orNull(client.readContract({ ...read, functionName: 'getPoolAndPositionInfo', args: [tokenId] })), orNull(client.readContract({ ...read, functionName: 'getPositionLiquidity', args: [tokenId] }))]);
          return (!owner || (positionOwner !== null && lower(positionOwner) === lower(owner))) && info !== null && liquidity !== null && samePool(info[0], pool) ? { tokenId, liquidity, ...positionRange(info[1]) } : null;
        }),
      );
      return found.filter((position) => position !== null);
    },
  };
}
