import { feeOf } from '../../domain/fee';
import { frozenConditions, freezeOf, isGradeStale, type FreezeView } from '../../domain/freeze';
import { gradeViewOf, letterOf, pendingUpgradeOf, type GradeView } from '../../domain/grade';
import type { Letter, Pips, Seconds } from '../../domain/types';
import type { RiskSnapshot } from '../ports/risk';

export type PendingView = { letter: Letter; feePips: Pips; remaining: Seconds; estimate: boolean };
export type RiskView = { grade: GradeView; feePips: Pips; freeze: FreezeView; gradeStale: boolean; pending: PendingView | null };

export function riskViewOf(snapshot: RiskSnapshot): RiskView {
  const { stored, onchain, hysteresis, fees, now, lastDay, marketSamples, legs } = snapshot;
  const conditions = frozenConditions({ now, lastDay, marketSamples, legs });
  const upgrade = stored === null ? null : pendingUpgradeOf(stored, hysteresis);
  return {
    grade: gradeViewOf(stored),
    feePips: feeOf(fees, onchain.notch),
    freeze: freezeOf(onchain.frozen, stored, conditions),
    // unknown or never graded counts as stale: a refresh is what fixes it
    gradeStale: stored === null || stored.notch === null || isGradeStale(stored.pokedAt, now),
    pending: upgrade && {
      letter: letterOf(upgrade.notch),
      feePips: feeOf(fees, upgrade.notch),
      remaining: Math.max(0, upgrade.eligibleAt - now),
      estimate: upgrade.estimate,
    },
  };
}
