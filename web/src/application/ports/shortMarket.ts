import type { Address, Pips, Wad } from '../../domain/types';
import type { Capable, TxResult } from './capability';

export type ShortQuote = { borrowRateApr: number; maxLtv: number; entryNav: Wad; liquidationNav: Wad; gradeFee: Pips };
export type ShortPosition = {
  id: string;
  size: Wad;
  entryNav: Wad;
  borrowed: Wad;
  collateral: bigint;
  healthFactor: number;
  liquidationNav: Wad;
  accruedInterest: bigint;
};

export interface ShortMarketPort extends Capable<'short'> {
  quoteOpen(basket: Address, collateral: bigint, size: Wad): Promise<ShortQuote>;
  open(basket: Address, collateral: bigint, size: Wad): Promise<TxResult>;
  close(positionId: string): Promise<TxResult>;
  positions(account: Address): Promise<readonly ShortPosition[]>;
}
