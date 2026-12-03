import { feeOn } from './fee';
import type { Address, Pips, Seconds } from './types';
import { mulDivUp } from './wad';

export const USDG_UNIT = 10n ** 6n;
export const TERM_SECONDS: Seconds = 86_400;
export const AUCTION_SECONDS: Seconds = 900;
export const EXTENSION_SECONDS: Seconds = 300;
export const DRIP_WINDOW_SECONDS: Seconds = 3_600;
const MIN_INCREMENT_BPS = 500n;
const BPS = 10_000n;
const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';

// sim/out/params.json minRent from the LVR study of 2026-11-30, USDG per day in 6-decimal units
export const calibratedRentFloors: readonly bigint[] = [
  10_000_000n, 10_000_000n, 10_000_000n, 10_000_000n, 12_700_000n, 17_300_000n,
  23_300_000n, 31_000_000n, 39_800_000n, 60_800_000n, 100_400_000n, 150_000_000n,
];

export type AuctionRaw = { bidder: Address; end: Seconds; amount: bigint };
export type TermRaw = { manager: Address; end: Seconds };
export type SeatEpoch =
  | { kind: 'idle' }
  | { kind: 'open'; end: Seconds; high: bigint; bidder: Address }
  | { kind: 'ended'; high: bigint; bidder: Address }
  | { kind: 'term'; manager: Address; end: Seconds };
export type BidCheck = { ok: true } | { ok: false; reason: 'term-active' | 'frozen' | 'auction-ended' | 'below-minimum' };
export type RentState = { rent: bigint; carry: bigint; donated: bigint; termEnd: Seconds; lastDrip: Seconds };

const max = (a: bigint, b: bigint): bigint => (a > b ? a : b);
const min = (a: bigint, b: bigint): bigint => (a < b ? a : b);

export const isSeated = (term: TermRaw | null, now: Seconds): boolean => term !== null && now < term.end;

export function epochOf(auction: AuctionRaw, term: TermRaw, now: Seconds): SeatEpoch {
  if (now < term.end) return { kind: 'term', manager: term.manager, end: term.end };
  if (auction.bidder === ZERO_ADDRESS) return { kind: 'idle' };
  const { bidder, amount: high } = auction;
  return now < auction.end ? { kind: 'open', end: auction.end, high, bidder } : { kind: 'ended', high, bidder };
}

export const minNextBid = (floor: bigint, high: bigint): bigint =>
  high === 0n ? floor : max(floor, high + mulDivUp(high, MIN_INCREMENT_BPS, BPS));

export function bidCheck(epoch: SeatEpoch, floor: bigint, frozen: boolean, amount: bigint): BidCheck {
  if (epoch.kind === 'term') return { ok: false, reason: 'term-active' };
  if (frozen) return { ok: false, reason: 'frozen' };
  if (epoch.kind === 'ended') return { ok: false, reason: 'auction-ended' };
  const high = epoch.kind === 'open' ? epoch.high : 0n;
  return amount < minNextBid(floor, high) ? { ok: false, reason: 'below-minimum' } : { ok: true };
}

export function bidEndOf(epoch: SeatEpoch, now: Seconds): Seconds {
  if (epoch.kind !== 'open') return now + AUCTION_SECONDS;
  return epoch.end - now < EXTENSION_SECONDS ? now + EXTENSION_SECONDS : epoch.end;
}

export function rentDue({ rent, carry, donated, termEnd, lastDrip }: RentState, now: Seconds): bigint {
  const elapsed = termEnd === 0 ? 0 : Math.min(now - (termEnd - TERM_SECONDS), TERM_SECONDS);
  const vested = (rent * BigInt(elapsed)) / BigInt(TERM_SECONDS);
  const window = BigInt(Math.min(now - lastDrip, DRIP_WINDOW_SECONDS));
  const owed = max(0n, carry + vested - donated);
  return min(owed, mulDivUp(rent + carry, window, BigInt(TERM_SECONDS)));
}

export const breakEvenVolume = (rentPerDay: bigint, pips: Pips): bigint => (rentPerDay * 1_000_000n) / BigInt(pips);

export const curatorPnl = (rentPerDay: bigint, dailyVolume: bigint, pips: Pips): bigint =>
  feeOn(dailyVolume, pips) - rentPerDay;

export function rentVested(rent: bigint, termEnd: Seconds, now: Seconds): bigint {
  const elapsed = Math.max(0, Math.min(now - (termEnd - TERM_SECONDS), TERM_SECONDS));
  return (rent * BigInt(elapsed)) / BigInt(TERM_SECONDS);
}

export type Floor = { amount: bigint; source: 'grade' | 'lvr' | 'pending' };

export function floorOf(minRent: bigint, lvrRent: bigint | null): Floor {
  if (lvrRent === null) return { amount: minRent, source: 'pending' };
  return lvrRent > minRent ? { amount: lvrRent, source: 'lvr' } : { amount: minRent, source: 'grade' };
}
