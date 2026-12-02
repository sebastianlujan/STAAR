import type { Address } from '../../domain/duties.ts';

export type AuctionState = { readonly bidder: Address; readonly end: bigint };

export interface RiskOracle {
  /** Null while no weekday is ready, where the contract reverts NoDayReady. */
  nextDay(): Promise<bigint | null>;
  /** The feeds in hint order: the market feed, then each asset's feed in registry order. */
  hintFeeds(): Promise<Address[]>;
  /** The last sampled round of each feed, in hint order. */
  lastRounds(feeds: readonly Address[]): Promise<bigint[]>;
  sample(hints: readonly bigint[]): Promise<void>;
}

export interface BasketFactory {
  /** Every basket the factory created, in creation order. */
  baskets(): Promise<Address[]>;
}

/** The singleton seat auction, keyed by basket. */
export interface SeatAuction {
  auction(basket: Address): Promise<AuctionState>;
  settle(basket: Address): Promise<void>;
  /** Pokes the basket's grade, then donates its vested rent less the caller's tip. */
  drip(basket: Address): Promise<void>;
}
