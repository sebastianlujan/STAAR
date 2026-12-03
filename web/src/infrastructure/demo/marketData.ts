import { RANGE_SECONDS, type History, type HistoryRange, type LegSeries, type MarketDataPort, type NavSnapshot } from '../../application/ports/marketData';
import type { Address } from '../../domain/types';
import { DEMO_REFS, demoBasketOf, navOfSnapshot, priceWadOf, refOf, scenarioOf } from './basket';
import type { DemoEngine } from './engine';
import { MARKET_LEG, marketVolFor, type DemoLeg } from './market';
import { mulberry32, normal } from './prng';

const DAY_S = 86_400;
const YEAR_S = 365 * DAY_S;
const POINTS = 120;
const LEVEL_SCALE = 1e9;
const SPAN_S = RANGE_SECONDS;
const RANGES = Object.keys(SPAN_S);
// the lead basket keeps offset 0, so its series match a single-basket demo with the same seed
const seedOffsetOf = (basket: Address) => DEMO_REFS.indexOf(demoBasketOf(basket)) * 7_919;

export function createDemoMarketData(engine: DemoEngine, seed: number): MarketDataPort {
  const read = (basket: Address): NavSnapshot => {
    const ref = demoBasketOf(basket);
    const snapshot = engine.snapshot();
    return {
      basket: ref.address,
      block: null,
      now: snapshot.now,
      navWad: navOfSnapshot(snapshot, ref),
      legs: ref.legs.map((leg) => ({ symbol: leg.symbol, priceWad: priceWadOf(snapshot, leg), updatedAt: snapshot.updatedAt })),
      marketOpen: snapshot.marketOpen,
    };
  };

  const history = (basket: Address, range: HistoryRange): History => {
    const ref = demoBasketOf(basket);
    const snapshot = engine.snapshot();
    const { now } = snapshot;
    const scenario = scenarioOf(snapshot, ref);
    const nav = navOfSnapshot(snapshot, ref);
    const rng = mulberry32(seed + RANGES.indexOf(range) + seedOffsetOf(basket));
    const step = SPAN_S[range] / (POINTS - 1);
    const sigma = scenario.vol * Math.sqrt(step / YEAR_S);
    let level = 0;
    const points = Array.from({ length: POINTS }, (_, k) => {
      const point = { t: now - Math.round(k * step), navWad: (nav * BigInt(Math.round(Math.exp(level) * LEVEL_SCALE))) / BigInt(LEVEL_SCALE) };
      level += sigma * normal(rng);
      return point;
    });
    return { points: points.reverse(), startsAt: now - SPAN_S[range], truncated: false, step: false };
  };

  // seeded walk back from the live price, on the same grid as history() so the series line up
  const walkOf = (leg: DemoLeg, range: HistoryRange, salt: number): LegSeries['points'] => {
    const snapshot = engine.snapshot();
    const step = SPAN_S[range] / (POINTS - 1);
    const marketVol = marketVolFor(snapshot.scenario.vol);
    const rng = mulberry32(seed + RANGES.indexOf(range) + salt);
    const sigma = Math.sqrt((leg.beta * marketVol) ** 2 + leg.idioVol ** 2) * Math.sqrt(step / YEAR_S);
    const now = priceWadOf(snapshot, leg);
    let level = 0;
    const points = Array.from({ length: POINTS }, (_, k) => {
      const point = { t: snapshot.now - Math.round(k * step), priceWad: (now * BigInt(Math.round(Math.exp(level) * LEVEL_SCALE))) / BigInt(LEVEL_SCALE) };
      level += sigma * normal(rng);
      return point;
    });
    return points.reverse();
  };

  const legHistory = (basket: Address, range: HistoryRange): LegSeries[] =>
    demoBasketOf(basket).legs.map((leg, i) => ({ symbol: leg.symbol, points: walkOf(leg, range, 1000 * (i + 1) + seedOffsetOf(basket)) }));

  return {
    capability: (feature) => (feature === 'shelf' ? 'unavailable' : 'live'),
    listBaskets: async () => DEMO_REFS.map(refOf),
    readNav: async (basket) => read(basket),
    watchNav: (basket) => (onValue) => {
      onValue(read(basket));
      return engine.subscribe(() => onValue(read(basket)));
    },
    history: async (basket, range) => history(basket, range),
    legHistory: async (basket, range) => legHistory(basket, range),
    marketHistory: async (range) => walkOf(MARKET_LEG, range, 999),
  };
}
