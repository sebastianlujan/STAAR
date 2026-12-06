import type { Address, Hex, TokenRef } from '../../domain/types';
import type { TxProgress } from './wallet';
import type { Capable, TxResult } from './capability';

export type PoolSnapshot = {
  basket: Address;
  poolId: Hex;
  currencies: readonly [TokenRef, TokenRef];
  tickSpacing: number;
  sqrtPriceX96: bigint;
  tick: number;
  liquidity: bigint;
};
export type LiquidityOrder = { basket: Address; tickLower: number; tickUpper: number; amount0Max: bigint; amount1Max: bigint };

export type Position = { tokenId: bigint; liquidity: bigint; tickLower: number; tickUpper: number };

export interface PoolPort extends Capable<'addRemove'> {
  readPool(basket: Address): Promise<PoolSnapshot>;
  addLiquidity(order: LiquidityOrder, onState?: TxProgress): Promise<TxResult>;
  removeLiquidity(tokenId: bigint, liquidity: bigint, onState?: TxProgress): Promise<TxResult>;
  mintedPosition(hash: Hex): Promise<bigint | null>;
  // ids that are burned, belong to another pool, or have another owner are left out
  readPositions(basket: Address, tokenIds: readonly bigint[], owner?: Address): Promise<readonly Position[]>;
}
