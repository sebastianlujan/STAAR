import type { Letter, Notch, Seconds, Wad } from './types';

export const LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-'] as const satisfies readonly Letter[];
// StarrRiskOracle._notchOf: base 1/4/7/10 plus _adjustment, which is only 0 or +1, so 0/3/6/9 never apply
export const REACHABLE_NOTCHES = [1, 2, 4, 5, 7, 8, 10, 11] as const satisfies readonly Notch[];
export const DEFAULT_HYSTERESIS_S: Seconds = 432_000;
export const MIN_SAMPLES = 30;

export type StoredRisk = {
  notch: Notch | null;
  frozen: boolean;
  pendingNotch: Notch;
  pendingSince: Seconds;
  pokedAt: Seconds;
};
export type Hysteresis = { seconds: Seconds; known: boolean };
export type PendingUpgrade = { notch: Notch; eligibleAt: Seconds; estimate: boolean };
export type GradeView = { kind: 'graded'; notch: Notch; letter: Letter } | { kind: 'ungraded' };

const WAD_FLOAT = 1e18;

export const letterOf = (notch: Notch): Letter => LETTERS[notch];

// Edges belong to the higher band, as in the oracle
export function bandOf(sigma: Wad): readonly [string, string] {
  return sigma < 12n * 10n ** 16n
    ? ['A', 'under 12%']
    : sigma < 20n * 10n ** 16n
      ? ['B', '12% to 20%']
      : sigma < 30n * 10n ** 16n
        ? ['C', '20% to 30%']
        : ['D', '30% or above'];
}

export function notchOf(sigma: Wad, anyLegUnder30: boolean): Notch {
  const base = sigma < 12n * 10n ** 16n ? 1 : sigma < 20n * 10n ** 16n ? 4 : sigma < 30n * 10n ** 16n ? 7 : 10;
  return (base + (anyLegUnder30 ? 1 : 0)) as Notch;
}

export function applyPoke(stored: StoredRisk, target: Notch, frozen: boolean, now: Seconds, delay: Seconds): StoredRisk {
  const next = { ...stored, frozen, pokedAt: now };
  if (stored.notch === null || target >= stored.notch) return { ...next, notch: target, pendingSince: 0 };
  if (next.pendingSince === 0) {
    next.pendingNotch = target;
    next.pendingSince = now;
  } else if (target > next.pendingNotch) {
    next.pendingNotch = target;
  }
  return now - next.pendingSince >= delay ? { ...next, notch: next.pendingNotch, pendingSince: 0 } : next;
}

export function pendingUpgradeOf(stored: StoredRisk, hysteresis: Hysteresis): PendingUpgrade | null {
  if (stored.notch === null || stored.pendingSince === 0 || stored.pendingNotch >= stored.notch) return null;
  const eligibleAt = stored.pendingSince + hysteresis.seconds;
  return { notch: stored.pendingNotch, eligibleAt, estimate: !hysteresis.known };
}

export const gradeViewOf = (stored: StoredRisk | null): GradeView =>
  stored === null || stored.notch === null
    ? { kind: 'ungraded' }
    : { kind: 'graded', notch: stored.notch, letter: letterOf(stored.notch) };
