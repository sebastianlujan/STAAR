import type { History, HistoryRange, MarketDataPort, NavSnapshot } from '../../application/ports/marketData';
import type { Seconds } from '../../domain/types';
import { BASKET, BASKET_REF, navOfSnapshot, priceWadOf } from './basket';
import type { DemoEngine } from './engine';
import { BASKET_LEGS } from './market';
import { mulberry32, normal } from './prng';

const DAY_S = 86_400;
const YEAR_S = 365 * DAY_S;
const POINTS = 120;
const LEVEL_SCALE = 1e9;
const SPAN_S: Record<HistoryRange, Seconds> = { '1D': DAY_S, '1W': 7 * DAY_S, '1M': 30 * DAY_S, '3M': 90 * DAY_S, '1Y': YEAR_S, ALL: 2 * YEAR_S };
const RANGES = Object.keys(SPAN_S);

export function createDemoMarketData(engine: DemoEngine, seed: number): MarketDataPort {
  const read = (): NavSnapshot => {
    const snapshot = engine.snapshot();
    return {
      basket: BASKET,
      block: null,
      now: snapshot.now,
      navWad: navOfSnapshot(snapshot),
      legs: BASKET_LEGS.map((leg) => ({ symbol: leg.symbol, priceWad: priceWadOf(snapshot, leg), updatedAt: snapshot.updatedAt })),
      marketOpen: snapshot.marketOpen,
    };
  };

  const history = (range: HistoryRange): History => {
    const { now, scenario } = engine.snapshot();
    const nav = navOfSnapshot(engine.snapshot());
    const rng = mulberry32(seed + RANGES.indexOf(range));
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

  return {
    capability: (feature) => (feature === 'shelf' ? 'unavailable' : 'live'),
    listBaskets: async () => [BASKET_REF],
    readNav: async () => read(),
    watchNav: () => (onValue) => {
      onValue(read());
      return engine.subscribe(() => onValue(read()));
    },
    history: async (_basket, range) => history(range),
  };
}
