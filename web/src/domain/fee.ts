import type { Address, FeeSchedule, Notch, Pips } from './types';

const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';
const PIPS_PER_UNIT = 1_000_000n;

export type FeeRecipient = 'lps' | 'seatHolder';

export const placeholderFeeSchedule: FeeSchedule = Array.from({ length: 12 }, (_, notch) => 500 + 500 * notch);

export function feeOf(schedule: FeeSchedule, notch: Notch): Pips {
  const pips = schedule[notch];
  if (pips === undefined) throw new RangeError(`no fee for notch ${notch}`);
  return pips;
}

export const feePercent = (pips: Pips): number => pips / 1e4;
export const feeOn = (amount: bigint, pips: Pips): bigint => (amount * BigInt(pips)) / PIPS_PER_UNIT;
export const feeRecipientOf = (manager: Address): FeeRecipient => (manager === ZERO_ADDRESS ? 'lps' : 'seatHolder');
export const lpFeeOf = (pips: Pips, seated: boolean): Pips => (seated ? 0 : pips);
export const feeCurrencyOf = (seated: boolean): 'input' | 'output' => (seated ? 'output' : 'input');
