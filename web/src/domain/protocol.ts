import { frozenConditions, type Condition, type FreezeInput } from './freeze';
import { dowOf, maxFeedAge } from './time';
import type { Seconds } from './types';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export type LegHealth = { symbol: string; ageS: Seconds | null; stale: boolean; samples: number };
export type Health = {
  maxAgeS: Seconds;
  legs: readonly LegHealth[];
  marketSamples: number;
  lastSampled: string;
  conditions: readonly Condition[];
  storedFrozen: boolean;
  liveFrozen: boolean;
};

export function healthOf(input: FreezeInput, storedFrozen: boolean): Health {
  const maxAgeS = maxFeedAge(input.now);
  const conditions = frozenConditions(input);
  return {
    maxAgeS,
    legs: input.legs.map(({ symbol, updatedAt, samples }) => {
      const ageS = updatedAt === null ? null : Math.max(0, input.now - updatedAt);
      return { symbol, ageS, stale: ageS !== null && ageS > maxAgeS, samples };
    }),
    marketSamples: input.marketSamples,
    lastSampled: WEEKDAYS[dowOf(input.lastDay)] ?? 'unknown',
    conditions,
    storedFrozen,
    liveFrozen: conditions.length > 0,
  };
}
