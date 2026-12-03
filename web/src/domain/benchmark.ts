import { indexOf, type LegRound } from './nav';
import type { Seconds, Wad } from './types';
import { wadToNumber } from './wad';

// a feed's price holds until its next round, so each time reads the last round at or before it; before the first round there is no price
export function alignRounds(times: readonly Seconds[], rounds: readonly LegRound[]): (Wad | null)[] {
  let c = -1;
  return times.map((t) => {
    while (rounds[c + 1] !== undefined && (rounds[c + 1] as LegRound).t <= t) c += 1;
    return c < 0 ? null : (rounds[c] as LegRound).priceWad;
  });
}

// 100 at the first priced point, so the axis reads as % change; gaps stay null
export function rebase(values: readonly (Wad | null)[]): (number | null)[] {
  const base = values.find((v) => v !== null && v !== 0n) ?? null;
  return values.map((v) => (v === null || base === null ? null : wadToNumber(indexOf(v, base) ?? 0n)));
}

export const rangeChange = (rebased: readonly (number | null)[]): number | null => {
  const last = rebased.findLast((v) => v !== null);
  return last === undefined || last === null ? null : last - 100;
};

export const spreadOf = (basket: number | null, benchmark: number | null): number | null =>
  basket === null || benchmark === null ? null : basket - benchmark;
