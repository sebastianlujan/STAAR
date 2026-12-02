import type { Address, TokenRef, Wad } from '../../domain/types';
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

export interface TradePort extends Capable<'long' | 'mintRedeem' | 'claimOwed'> {
  quote(request: SwapRequest): Promise<PoolQuote>;
  swap(request: SwapRequest, minOut: bigint): Promise<TxResult>;
  mint(basket: Address, shares: Wad): Promise<TxResult>;
  redeem(basket: Address, shares: Wad): Promise<TxResult>;
  claimOwed(basket: Address, token: Address): Promise<TxResult>;
}
