import type { Address, FeeSchedule, Notch, Pips } from './types';

const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';
const PIPS_PER_UNIT = 1_000_000n;

export type FeeRecipient = 'lps' | 'seatHolder';

// sim/out/params.json feeByNotch from the LVR study of 2026-11-30
export const calibratedFeeSchedule: FeeSchedule = [100, 100, 100, 100, 127, 173, 233, 310, 398, 608, 1004, 1500];

export function feeOf(schedule: FeeSchedule, notch: Notch): Pips {
  const pips = schedule[notch];
  if (pips === undefined) throw new RangeError(`no fee for notch ${notch}`);
  return pips;
}

export const feePercent = (pips: Pips): number => pips / 1e4;
export const feeOn = (amount: bigint, pips: Pips): bigint => (amount * BigInt(pips)) / PIPS_PER_UNIT;
export const feeRecipientOf = (manager: Address | null): FeeRecipient => (manager === null || manager === ZERO_ADDRESS ? 'lps' : 'seatHolder');
export const lpFeeOf = (pips: Pips, seated: boolean): Pips => (seated ? 0 : pips);
export const feeCurrencyOf = (seated: boolean): 'input' | 'output' => (seated ? 'output' : 'input');

// Exact, as the protocol fee ladder shows it: 127 pips is 0.0127%, 310 is 0.031%
export const feeText = (pips: Pips): string => `${feePercent(pips)}%`;
