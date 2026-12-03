import { bandOf } from './grade';
import { contributionsOf, sharesOf, weightsOf, type RiskLeg } from './risk';
import type { Address, Wad } from './types';
import { WAD } from './wad';

export type LegShare<T> = { leg: T; weight: number; share: number | null };
export type ExplainerView = {
  legs: { token: Address; weight: number; share: number | null }[];
  reason: FeeReason | null;
  samples: number;
};
export type FeeReason = { vol: number; beta: number; band: string; range: string };

export function legSharesOf<T extends RiskLeg>(legs: readonly T[], marketVariance: Wad): LegShare<T>[] {
  const weights = weightsOf(legs);
  const shares = sharesOf(contributionsOf(weights, legs, marketVariance).c);
  return legs.map((leg, i) => ({ leg, weight: Number(weights[i] ?? 0n) / 1e18, share: shares[i] ?? null }));
}

export function feeReasonOf(sigma: { sigma: Wad; beta: Wad } | null): FeeReason | null {
  if (sigma === null) return null;
  const [band, range] = bandOf(sigma.sigma);
  return { vol: Number(sigma.sigma) / 1e18, beta: Number((sigma.beta * 1000n) / WAD) / 1000, band, range };
}
