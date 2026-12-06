import type { LegRef, Pips, Seconds, Wad } from './types';
import { WAD, mulDivUp } from './wad';

export type LegPrice = { units: Wad; priceWad: Wad };
export type LegRound = { t: Seconds; priceWad: Wad };
export type LegHistory = { units: Wad; rounds: readonly LegRound[] };
export type NavPoint = { t: Seconds; navWad: Wad };

const PIPS_ONE = 1_000_000n;

export const priceToWad = (answer: bigint, decimals: number): Wad =>
  decimals <= 18 ? answer * 10n ** BigInt(18 - decimals) : answer / 10n ** BigInt(decimals - 18);

export const navOf = (legs: readonly LegPrice[]): Wad =>
  legs.reduce((sum, leg) => sum + leg.units * leg.priceWad, 0n) / WAD;

export function navSeries(legs: readonly LegHistory[], from: Seconds, now: Seconds): NavPoint[] {
  const times = [...new Set([from, ...legs.flatMap((l) => l.rounds.map((r) => r.t)).filter((t) => t > from && t < now)])].sort(
    (a, b) => a - b,
  );
  const cursor = legs.map(() => -1);
  const points: NavPoint[] = [];
  for (const t of [...times, now]) {
    const priced = legs.map((leg, i) => {
      let c = cursor[i] ?? -1;
      while (leg.rounds[c + 1] !== undefined && (leg.rounds[c + 1] as LegRound).t <= t) c += 1;
      cursor[i] = c;
      return c < 0 ? null : { units: leg.units, priceWad: (leg.rounds[c] as LegRound).priceWad };
    });
    if (priced.every((p) => p !== null)) points.push({ t, navWad: navOf(priced) });
  }
  return points;
}

export const rebased = (prices: readonly Wad[]): number[] => {
  const base = Number(prices[0] ?? 0n);
  return prices.map((p) => (base === 0 ? 0 : (Number(p) / base) * 100));
};

export const indexOf = (nav: Wad, base: Wad): Wad | null => (base === 0n ? null : (nav * 100n * WAD) / base);

export const changeOf = (nav: Wad, base: Wad): Wad | null => (base === 0n ? null : ((nav - base) * WAD) / base);

export const mintAmounts = (legs: readonly LegRef[], shares: Wad): bigint[] =>
  legs.map((leg) => mulDivUp(shares, leg.units, WAD));

export const redeemAmounts = (legs: readonly LegRef[], shares: Wad): bigint[] =>
  legs.map((leg) => (shares * leg.units) / WAD);

// the grade fee is charged on top, so impact is measured against the post-fee spot output
export function priceImpactBps(out: bigint, spotOut: bigint, pips: Pips): number {
  const expected = (spotOut * (PIPS_ONE - BigInt(pips))) / PIPS_ONE;
  return expected <= 0n || out >= expected ? 0 : Number(((expected - out) * 10_000n) / expected);
}

export function weightsOf(legs: readonly LegPrice[]): number[] {
  const values = legs.map((leg) => leg.units * leg.priceWad);
  const total = values.reduce((sum, value) => sum + value, 0n);
  return values.map((value) => (total === 0n ? 0 : Number((value * 1_000_000n) / total) / 1e6));
}

// the trade's price per share against NAV, in bps: positive is a premium, negative a discount; null hides it
export function vsNavBps(usd: Wad, shares: Wad, nav: Wad | null): number | null {
  if (nav === null || nav <= 0n || shares <= 0n) return null;
  return Number((((usd * WAD) / shares - nav) * 10_000n) / nav);
}
