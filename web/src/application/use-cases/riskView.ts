import { feeOf } from '../../domain/fee';
import { frozenConditions, freezeOf, type FreezeView } from '../../domain/freeze';
import { gradeViewOf, pendingUpgradeOf, type GradeView, type PendingUpgrade } from '../../domain/grade';
import type { Pips } from '../../domain/types';
import type { RiskSnapshot } from '../ports/risk';

export type RiskView = { grade: GradeView; feePips: Pips; freeze: FreezeView; pending: PendingUpgrade | null };

export function riskViewOf(snapshot: RiskSnapshot): RiskView {
  const { stored, onchain, hysteresis, fees, now, lastDay, marketSamples, legs } = snapshot;
  const conditions = frozenConditions({ now, lastDay, marketSamples, legs });
  return {
    grade: gradeViewOf(stored),
    feePips: feeOf(fees, onchain.notch),
    freeze: freezeOf(onchain.frozen, stored, conditions),
    pending: stored === null ? null : pendingUpgradeOf(stored, hysteresis),
  };
}
