import type { Seconds } from './types';

const DAY = 86400;
const HOUR = 3600;
const MARKET_OPEN_S = 13.5 * HOUR;
const MARKET_CLOSE_S = 20 * HOUR;

export const dayOf = (ts: Seconds): number => Math.floor(ts / DAY);
export const dowOf = (day: number): number => (day + 4) % 7;
export const gridTime = (day: number): Seconds => day * DAY + 75900;

export function weekdayFrom(day: number): number {
  const d = dowOf(day);
  return d === 6 ? day + 2 : d === 0 ? day + 1 : day;
}

export const isLagging = (lastDay: number, now: Seconds): boolean =>
  gridTime(weekdayFrom(weekdayFrom(lastDay + 1) + 1)) <= now;

export const maxFeedAge = (now: Seconds): Seconds => ([6, 0, 1].includes(dowOf(dayOf(now))) ? 73 : 25) * HOUR;

export const agoText = (s: Seconds): string =>
  s < 5 ? 'just now' : s < 60 ? `${Math.floor(s)} s ago` : `${Math.floor(s / 60)} min ago`;

// shortcut: no DST or exchange holidays, upgrade when the feed calendar is on-chain
export const isMarketOpen = (now: Seconds): boolean => {
  const dow = dowOf(dayOf(now));
  const t = now % DAY;
  return dow >= 1 && dow <= 5 && t >= MARKET_OPEN_S && t < MARKET_CLOSE_S;
};
