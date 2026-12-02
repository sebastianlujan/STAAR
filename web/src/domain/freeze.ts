import type { StoredRisk } from './grade';
import { isLagging, maxFeedAge } from './time';
import type { Seconds } from './types';

export type ConditionCode =
  | 'market-unsampled'
  | 'sampling-lag'
  | 'unregistered'
  | 'leg-unsampled'
  | 'token-unreadable'
  | 'paused'
  | 'oracle-paused'
  | 'feed-unreadable'
  | 'stale-feed';
export type ClearedCause = 'never-poked' | 'stale-grade' | 'resolved' | 'unknown';
export type Condition = { code: ConditionCode; leg?: string };
export type FreezeView =
  | { state: 'live' }
  | { state: 'freezing'; conditions: readonly Condition[] }
  | { state: 'frozen'; conditions: readonly Condition[] }
  | { state: 'cleared'; cause: ClearedCause };

export type FreezeLeg = {
  symbol: string;
  feed: string | null;
  samples: number;
  paused: boolean | null;
  oraclePaused: boolean | null;
  updatedAt: Seconds | null;
};
export type FreezeInput = { now: Seconds; lastDay: number; marketSamples: number; legs: readonly FreezeLeg[] };

export function frozenConditions({ now, lastDay, marketSamples, legs }: FreezeInput): Condition[] {
  const out: Condition[] = [];
  if (marketSamples === 0) out.push({ code: 'market-unsampled' });
  if (isLagging(lastDay, now)) out.push({ code: 'sampling-lag' });
  for (const leg of legs) {
    const add = (code: ConditionCode) => out.push({ code, leg: leg.symbol });
    if (!leg.feed) {
      add('unregistered');
      continue;
    }
    if (leg.samples === 0) add('leg-unsampled');
    if (leg.paused === null || leg.oraclePaused === null) add('token-unreadable');
    if (leg.paused) add('paused');
    if (leg.oraclePaused) add('oracle-paused');
    if (leg.updatedAt === null) add('feed-unreadable');
    else if (leg.updatedAt + maxFeedAge(now) < now) add('stale-feed');
  }
  return out;
}

export const REASONS: Record<ConditionCode | ClearedCause, readonly [string, string]> = {
  'market-unsampled': ['The market price has no daily return recorded yet.', 'A keeper records the first daily market return.'],
  'sampling-lag': ['Daily price records are two or more weekdays behind.', 'A keeper records the missing days.'],
  unregistered: ['{leg} has no registered price feed.', 'The owner registers it, which is only possible before the basket is locked.'],
  'leg-unsampled': ['{leg} has no daily return recorded yet.', 'A keeper records its first daily return.'],
  'token-unreadable': ['{leg} does not say whether it is paused.', 'The token answers its pause checks again.'],
  paused: ['{leg} is paused.', 'The issuer unpauses the token.'],
  'oracle-paused': ['{leg} has its price oracle paused.', 'The issuer resumes the token oracle.'],
  'feed-unreadable': ['The {leg} price feed does not answer.', 'The feed answers again.'],
  'stale-feed': ['The {leg} feed is older than 25h (73h Saturday to Monday).', 'The feed posts a new round.'],
  'never-poked': ['Not graded yet.', 'Anyone can refresh the grade.'],
  'stale-grade': ['Grade not refreshed in 25h (73h Saturday to Monday).', 'Anyone can refresh the grade.'],
  resolved: ['The conditions that paused swaps have cleared.', 'Anyone can refresh the grade to reopen swaps.'],
  unknown: ['The grade state could not be read.', 'Reload, or refresh the grade.'],
};

export const reasonText = ({ code, leg }: { code: ConditionCode | ClearedCause; leg?: string }): [string, string] => {
  const [what, fix] = REASONS[code];
  return [what.replace('{leg}', leg ?? ''), fix.replace('{leg}', leg ?? '')];
};

// Same rule as the oracle's riskOf: older than the longest feed age, strict
export const isGradeStale = (pokedAt: Seconds, now: Seconds): boolean => now - pokedAt > maxFeedAge(now);

function clearedCause(stored: StoredRisk | null): ClearedCause {
  if (stored === null) return 'unknown';
  if (stored.notch === null) return 'never-poked';
  return stored.frozen ? 'resolved' : 'stale-grade';
}

export function freezeOf(onchainFrozen: boolean, stored: StoredRisk | null, conditions: readonly Condition[]): FreezeView {
  if (!onchainFrozen) return conditions.length ? { state: 'freezing', conditions } : { state: 'live' };
  return conditions.length ? { state: 'frozen', conditions } : { state: 'cleared', cause: clearedCause(stored) };
}

export const swapsOpen = (view: FreezeView): boolean => view.state === 'live' || view.state === 'freezing';
