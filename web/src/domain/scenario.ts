import { feeOf, calibratedFeeSchedule } from './fee';
import { freezeOf, frozenConditions, type FreezeView } from './freeze';
import { DEFAULT_HYSTERESIS_S, MIN_SAMPLES, applyPoke, gradeViewOf, notchOf, pendingUpgradeOf, type GradeView, type PendingUpgrade, type StoredRisk } from './grade';
import { dayOf } from './time';
import type { Pips, Seconds } from './types';

export type ScenarioState = {
  now: Seconds;
  vol: number;
  samples: number;
  sampling: boolean;
  lastDay: number;
  stored: StoredRisk;
};
export type ScenarioEvent =
  | { type: 'snapshot'; vol: number }
  | { type: 'refresh' }
  | { type: 'advance' }
  | { type: 'lag' }
  | { type: 'resolve' };
export type ScenarioView = { grade: GradeView; feePips: Pips | null; pending: PendingUpgrade | null; freeze: FreezeView };

export const SCENARIO_START: Seconds = 1_796_212_800;
const ADVANCE_S: Seconds = DEFAULT_HYSTERESIS_S;
const LAG_DAYS = 5;
const VOL_SCALE = 1_000;

const volWad = (vol: number): bigint => BigInt(Math.round(vol * VOL_SCALE)) * 10n ** 15n;
const conditionsOf = (s: ScenarioState) =>
  frozenConditions({ now: s.now, lastDay: s.lastDay, marketSamples: s.samples, legs: [] });

export function initialScenario(): ScenarioState {
  const vol = 0.24;
  const notch = notchOf(volWad(vol), false);
  const stored = { notch, frozen: false, pendingNotch: notch, pendingSince: 0, pokedAt: SCENARIO_START };
  return { now: SCENARIO_START, vol, samples: MIN_SAMPLES, sampling: true, lastDay: dayOf(SCENARIO_START), stored };
}

function poke(s: ScenarioState): ScenarioState {
  const target = notchOf(volWad(s.vol), s.samples < MIN_SAMPLES);
  const frozen = conditionsOf(s).length > 0;
  return { ...s, stored: applyPoke(s.stored, target, frozen, s.now, DEFAULT_HYSTERESIS_S) };
}

export function stepScenario(s: ScenarioState, event: ScenarioEvent): ScenarioState {
  switch (event.type) {
    case 'snapshot':
      return poke({ ...s, vol: event.vol });
    case 'refresh':
      return poke(s);
    case 'advance': {
      const now = s.now + ADVANCE_S;
      return { ...s, now, lastDay: s.sampling ? dayOf(now) : s.lastDay };
    }
    case 'lag':
      return { ...s, sampling: false, lastDay: dayOf(s.now) - LAG_DAYS };
    case 'resolve':
      return { ...s, sampling: true, lastDay: dayOf(s.now) };
  }
}

export function viewOf(s: ScenarioState): ScenarioView {
  const grade = gradeViewOf(s.stored);
  return {
    grade,
    feePips: grade.kind === 'graded' ? feeOf(calibratedFeeSchedule, grade.notch) : null,
    pending: pendingUpgradeOf(s.stored, { seconds: DEFAULT_HYSTERESIS_S, known: true }),
    freeze: freezeOf(s.stored.frozen, s.stored, conditionsOf(s)),
  };
}
