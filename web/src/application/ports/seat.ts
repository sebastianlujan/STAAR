import type { Address, Seconds } from '../../domain/types';
import type { TxProgress } from './wallet';
import type { Capable, TxResult, Watch } from './capability';

export type SeatSnapshot = {
  basket: Address;
  block: bigint | null;
  now: Seconds;
  manager: Address | null;
  auction: { bidder: Address; end: Seconds; amount: bigint } | null;
  term: { manager: Address; end: Seconds } | null;
  rent: { amount: bigint; donated: bigint; carry: bigint; lastDrip: Seconds } | null;
  minRent: readonly bigint[];
  lvrRent: bigint | null;
  durations: { auction: Seconds; term: Seconds };
};
export type SeatAccount = { refund: bigint; claims: readonly [bigint, bigint]; operatorSet: boolean };
export type SeatFeature = 'bid' | 'settle' | 'claim' | 'payOutRent' | 'keeperRewards';

export interface SeatPort extends Capable<SeatFeature> {
  readSeat(basket: Address): Promise<SeatSnapshot>;
  watchSeat(basket: Address): Watch<SeatSnapshot>;
  readAccount(basket: Address, owner: Address): Promise<SeatAccount>;
  bid(basket: Address, amount: bigint, onState?: TxProgress): Promise<TxResult>;
  settle(basket: Address, onState?: TxProgress): Promise<TxResult>;
  payOutRent(basket: Address, onState?: TxProgress): Promise<TxResult>;
  claimFees(currency: Address, amount: bigint, onState?: TxProgress): Promise<TxResult>;
  withdrawRefund(onState?: TxProgress): Promise<TxResult>;
}
