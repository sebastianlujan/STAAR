import { encodeAbiParameters, hexToBigInt, keccak256, numberToHex, type Hex as ViemHex } from 'viem';
import type { StoredRisk } from '../../domain/grade';
import { isGradeStale } from '../../domain/freeze';
import type { Address, Notch, Seconds } from '../../domain/types';
import { seatAbi } from './abi';
import { lower, type ForkClient } from './client';

export type SeatRent = { amount: bigint; donated: bigint; carry: bigint; lastDrip: Seconds };
export type ReadAt = { block: bigint; now: Seconds; onchain: { notch: Notch; frozen: boolean } };
export type ForkStorage = {
  readRisk(basket: Address, at: ReadAt): Promise<StoredRisk | null>;
  readRent(basket: Address, block: bigint): Promise<SeatRent | null>;
};
export type StorageDeps = { client: ForkClient; oracle: Address; seat: Address };

// forge inspect StarrRiskOracle storageLayout, _risks
export const RISKS_SLOT = 7n;
// forge inspect StarrSeatAuction storageLayout, _seats; Seat is auction (2 slots), term, rent, rentPaid, carry, lastDrip
export const SEATS_SLOT = 13n;
const TERM_AT = 2n;
const RENT_AT = 3n;
const RENT_SLOTS = 4n;

const NEVER_POKED: StoredRisk = { notch: null, frozen: true, pendingNotch: 11, pendingSince: 0, pokedAt: 0 };
const NO_RENT: SeatRent = { amount: 0n, donated: 0n, carry: 0n, lastDrip: 0 };

const baseOf = (basket: Address, slot: bigint): bigint =>
  hexToBigInt(keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [basket, slot])));
const slotHex = (slot: bigint): ViemHex => numberToHex(slot, { size: 32 });
const field = (word: bigint, byte: number, size: number): bigint => (word >> BigInt(byte * 8)) & ((1n << BigInt(size * 8)) - 1n);

export function allowedSlots({ oracle, seat }: Pick<StorageDeps, 'oracle' | 'seat'>, basket: Address): ReadonlySet<string> {
  const risk = baseOf(basket, RISKS_SLOT);
  const seatBase = baseOf(basket, SEATS_SLOT);
  const seatSlots = Array.from({ length: Number(RENT_AT + RENT_SLOTS - TERM_AT) }, (_, i) => seatBase + TERM_AT + BigInt(i));
  return new Set([`${lower(oracle)}:${slotHex(risk)}`, ...seatSlots.map((slot) => `${lower(seat)}:${slotHex(slot)}`)]);
}

export function createForkStorage({ client, oracle, seat }: StorageDeps): ForkStorage {
  async function word(basket: Address, target: Address, slot: bigint, blockNumber: bigint): Promise<bigint> {
    const key = `${lower(target)}:${slotHex(slot)}`;
    if (!allowedSlots({ oracle, seat }, basket).has(key)) throw new Error(`storage slot ${key} is not allowlisted`);
    const value = await client.getStorageAt({ address: target, slot: slotHex(slot), blockNumber });
    return value === undefined ? 0n : hexToBigInt(value);
  }

  return {
    async readRisk(basket, { block, now, onchain: { notch, frozen } }) {
      const raw = await word(basket, oracle, baseOf(basket, RISKS_SLOT), block);
      if (raw === 0n) return notch === 11 && frozen ? NEVER_POKED : null;
      const plusOne = Number(field(raw, 0, 1));
      const pendingNotch = Number(field(raw, 2, 1));
      const stored = { frozen: field(raw, 1, 1) === 1n, pendingSince: Number(field(raw, 3, 5)), pokedAt: Number(field(raw, 8, 5)) };
      const consistent =
        plusOne >= 1 && plusOne <= 12 && pendingNotch <= 11 && notch === plusOne - 1 && frozen === (stored.frozen || isGradeStale(stored.pokedAt, now));
      return consistent ? { ...stored, notch: (plusOne - 1) as Notch, pendingNotch: pendingNotch as Notch } : null;
    },

    async readRent(basket, number) {
      const term = await client.readContract({ address: seat, abi: seatAbi, functionName: 'term', args: [basket], blockNumber: number });
      // The public getter proves no rent exists before a first term. Avoid a needless
      // historical storage request, which may be unavailable on a forked provider.
      if (term.end === 0) return NO_RENT;
      const base = baseOf(basket, SEATS_SLOT);
      const termWord = await word(basket, seat, base + TERM_AT, number);
      if (field(termWord, 20, 5) !== BigInt(term.end) || field(termWord, 0, 20) !== hexToBigInt(term.manager)) return null;
      const at = (i: bigint) => word(basket, seat, base + RENT_AT + i, number);
      const [amount, donated, carry, lastDrip] = await Promise.all([at(0n), at(1n), at(2n), at(3n)]);
      return donated <= amount ? { amount, donated, carry, lastDrip: Number(lastDrip) } : null;
    },
  };
}
