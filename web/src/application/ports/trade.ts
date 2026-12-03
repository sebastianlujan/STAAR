import type { Address, TokenRef, Wad } from '../../domain/types';
import type { TxProgress } from './wallet';
import type { Capable, TxResult } from './capability';

export type SwapRequest = { basket: Address; side: 'buy' | 'sell'; amountIn: bigint };
export type PoolQuote = {
  amountIn: bigint;
  amountOut: bigint;
  spotAmountOut: bigint;
  tokenIn: TokenRef;
  tokenOut: TokenRef;
  venue: 'referencePool' | 'basketPool' | 'simulated';
};

// quote throws this when the pool cannot fill the whole size
export class NotEnoughLiquidity extends Error {}

export interface TradePort extends Capable<'long' | 'mintRedeem' | 'claimOwed'> {
  quote(request: SwapRequest): Promise<PoolQuote>;
  swap(request: SwapRequest, minOut: bigint, onState?: TxProgress): Promise<TxResult>;
  mint(basket: Address, shares: Wad, onState?: TxProgress): Promise<TxResult>;
  redeem(basket: Address, shares: Wad, onState?: TxProgress): Promise<TxResult>;
  claimOwed(basket: Address, token: Address, onState?: TxProgress): Promise<TxResult>;
  // a leg left with the vault after a redeem whose transfer failed
  owedOf(basket: Address, token: Address, owner: Address): Promise<bigint>;
  balanceOf(token: Address, owner: Address): Promise<bigint | null>;
}
