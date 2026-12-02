import { LETTERS, REACHABLE_NOTCHES, bandOf, type GradeView } from './grade';
import { contributionsOf, sharesOf, weightsOf, type RiskLeg } from './risk';
import type { Address, FeeSchedule, Letter, Pips, Wad } from './types';
import { WAD } from './wad';

export type LegShare<T> = { leg: T; weight: number; share: number | null };
export type FeeBar = { letter: Letter; pips: Pips; applied: boolean; planned: boolean };
export type ExplainerView = {
  legs: { token: Address; weight: number; share: number | null }[];
  reason: FeeReason | null;
  samples: number;
  bars: FeeBar[];
};
export type FeeReason = { vol: number; beta: number; band: string; range: string };

export function legSharesOf<T extends RiskLeg>(legs: readonly T[], marketVariance: Wad): LegShare<T>[] {
  const weights = weightsOf(legs);
  const shares = sharesOf(contributionsOf(weights, legs, marketVariance).c);
  return legs.map((leg, i) => ({ leg, weight: Number(weights[i] ?? 0n) / 1e18, share: shares[i] ?? null }));
}

export const feeBarsOf = (schedule: FeeSchedule, grade: GradeView): FeeBar[] =>
  schedule.map((pips, notch) => ({
    letter: LETTERS[notch] ?? 'D-',
    pips,
    applied: grade.kind === 'graded' && grade.notch === notch,
    planned: !(REACHABLE_NOTCHES as readonly number[]).includes(notch),
  }));

export function feeReasonOf(sigma: { sigma: Wad; beta: Wad } | null): FeeReason | null {
  if (sigma === null) return null;
  const [band, range] = bandOf(sigma.sigma);
  return { vol: Number(sigma.sigma) / 1e18, beta: Number((sigma.beta * 1000n) / WAD) / 1000, band, range };
}
