import type { Pips, Wad } from './types';
import { feeOf } from './fee';
import { freezeOf, frozenConditions, type FreezeInput, type FreezeLeg, type FreezeView } from './freeze';
import { gradeViewOf, type GradeView, type StoredRisk } from './grade';
import { WAD } from './wad';

export type RiskLeg = { units: bigint; lastPrice: bigint; beta: bigint; idio: bigint };
export type RiskRaw = Omit<FreezeInput, 'legs'> & {
  legs: readonly (RiskLeg & FreezeLeg)[];
  marketVariance: Wad;
  stored: StoredRisk | null;
  onchainFrozen: boolean;
  fees: readonly Pips[];
};

export const volOf = (variance: Wad): number => Math.sqrt((252 * Number(variance)) / 1e18);

export function weightsOf(legs: readonly Pick<RiskLeg, 'units' | 'lastPrice'>[]): bigint[] {
  const values = legs.map((l) => l.units * l.lastPrice);
  const total = values.reduce((a, b) => a + b, 0n);
  return values.map((v) => (total === 0n ? 0n : (v * WAD) / total));
}

export function contributionsOf(weights: readonly bigint[], legs: readonly Pick<RiskLeg, 'beta' | 'idio'>[], marketVariance: Wad) {
  const at = (i: number) => legs[i] ?? { beta: 0n, idio: 0n };
  const betaB = weights.reduce((s, w, i) => s + (w * at(i).beta) / WAD, 0n);
  const c = weights.map(
    (w, i) => (((((w * at(i).beta) / WAD) * betaB) / WAD) * marketVariance) / WAD + (((w * w) / WAD) * at(i).idio) / WAD,
  );
  return { betaB, c };
}

export function sharesOf(values: readonly bigint[]): (number | null)[] {
  const sum = values.reduce((a, b) => a + b, 0n);
  return values.map((v) => (sum === 0n ? null : Number((v * 10n ** 9n) / sum) / 1e9));
}

export type RiskCard = {
  grade: GradeView;
  fee: Pips | null;
  freeze: FreezeView;
  betaB: bigint;
  legs: (RiskLeg & FreezeLeg & { weight: bigint; contribution: bigint; share: number | null })[];
};

export function riskCardOf(raw: RiskRaw): RiskCard {
  const weights = weightsOf(raw.legs);
  const { betaB, c } = contributionsOf(weights, raw.legs, raw.marketVariance);
  const shares = sharesOf(c);
  const grade = gradeViewOf(raw.stored);
  return {
    grade,
    fee: grade.kind === 'graded' ? feeOf(raw.fees, grade.notch) : null,
    freeze: freezeOf(raw.onchainFrozen, raw.stored, frozenConditions(raw)),
    betaB,
    legs: raw.legs.map((l, i) => ({ ...l, weight: weights[i] ?? 0n, contribution: c[i] ?? 0n, share: shares[i] ?? null })),
  };
}
