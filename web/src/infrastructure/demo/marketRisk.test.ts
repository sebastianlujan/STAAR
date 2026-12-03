import { describe, expect, it, vi } from 'vitest';
import type { HistoryRange } from '../../application/ports/marketData';
import { calibratedFeeSchedule } from '../../domain/fee';
import { gradeViewOf } from '../../domain/grade';
import { WAD } from '../../domain/wad';
import { BASKET, DEMO_START, priceWadOf } from './basket';
import { createDemoEngine } from './engine';
import { MARKET_LEG } from './market';
import { createDemoMarketData } from './marketData';
import { createDemoRisk } from './risk';

const RANGES: readonly HistoryRange[] = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];

function demo(seed = 42) {
  let tick = () => undefined as void;
  const engine = createDemoEngine({ seed, now: DEMO_START, schedule: (run) => ((tick = run), () => undefined) });
  const marketData = createDemoMarketData(engine, seed);
  marketData.watchNav(BASKET)(() => undefined, vi.fn());
  return { engine, marketData, risk: createDemoRisk(engine), tick: () => tick() };
}

const collect = <T>(watch: (onValue: (value: T) => void, onError: () => void) => () => void) => {
  const seen: T[] = [];
  const stop = watch((value) => seen.push(value), vi.fn());
  return { seen, stop };
};

describe('capability matrix', () => {
  it('matches the P0 table for the demo', () => {
    const { marketData, risk } = demo();
    expect([marketData.capability('liveNav'), marketData.capability('history'), marketData.capability('shelf')]).toEqual(['live', 'live', 'unavailable']);
    expect(risk.capability('gradeHistory')).toBe('live');
    expect(['refresh', 'calibratedFees'].map((f) => risk.capability(f as 'refresh'))).toEqual(['preview', 'preview']);
    expect(['recordPrices', 'distanceToDefault', 'mainnet'].map((f) => risk.capability(f as 'mainnet'))).toEqual(['unavailable', 'unavailable', 'unavailable']);
  });
});

describe('market data', () => {
  it('starts open at the NAV 900 case and moves with the engine', async () => {
    const { marketData, tick } = demo();
    const first = await marketData.readNav(BASKET);
    expect(first.navWad).toBe(900n * WAD);
    expect(first.now).toBe(DEMO_START);
    expect(first.marketOpen).toBe(true);
    tick();
    expect((await marketData.readNav(BASKET)).navWad).not.toBe(first.navWad);
  });

  it('emits the current value first and stops after unsubscribe', () => {
    const { marketData, tick } = demo();
    const { seen, stop } = collect(marketData.watchNav(BASKET));
    tick();
    stop();
    tick();
    expect(seen.map((s) => s.now)).toEqual([DEMO_START, DEMO_START + 1]);
  });

  it('ends every history range at the live NAV, deterministically per seed', async () => {
    const a = demo();
    a.tick();
    const live = (await a.marketData.readNav(BASKET)).navWad;
    for (const range of RANGES) {
      const { points } = await a.marketData.history(BASKET, range);
      expect(points.at(-1)).toEqual({ t: DEMO_START + 1, navWad: live });
      expect(points.map((p) => p.t)).toEqual([...points.map((p) => p.t)].sort((x, y) => x - y));
    }
    const again = demo();
    again.tick();
    expect(await again.marketData.history(BASKET, '1M')).toEqual(await a.marketData.history(BASKET, '1M'));
    const other = demo(43);
    other.tick();
    expect((await other.marketData.history(BASKET, '1M')).points[0]).not.toEqual((await a.marketData.history(BASKET, '1M')).points[0]);
  });
});

describe('leg history', () => {
  it('ends each leg at its live price, deterministically', async () => {
    const a = demo();
    a.tick();
    const live = (await a.marketData.readNav(BASKET)).legs;
    const legs = await a.marketData.legHistory(BASKET, '1M');
    expect(legs.map((l) => l.symbol)).toEqual(live.map((l) => l.symbol));
    legs.forEach((leg, i) => expect(leg.points.at(-1)?.priceWad).toBe(live[i]?.priceWad));
    const again = demo();
    again.tick();
    expect(await again.marketData.legHistory(BASKET, '1M')).toEqual(legs);
  });

  it('walks SPY on the history grid, ending at its live price', async () => {
    const { marketData, engine } = demo();
    const [spy, nav] = await Promise.all([marketData.marketHistory('1W'), marketData.history(BASKET, '1W')]);
    expect(spy.map((p) => p.t)).toEqual(nav.points.map((p) => p.t));
    expect(spy.at(-1)?.priceWad).toBe(priceWadOf(engine.snapshot(), MARKET_LEG));
  });
});

describe('risk', () => {
  it('reads a C grade at 24% with the calibrated fee schedule, then a D at once in a storm', async () => {
    const { engine, risk } = demo();
    const calm = await risk.readRisk(BASKET);
    expect(gradeViewOf(calm.stored)).toMatchObject({ kind: 'graded', letter: 'C' });
    expect(calm.fees).toEqual(calibratedFeeSchedule);
    engine.apply({ kind: 'storm' });
    expect(gradeViewOf((await risk.readRisk(BASKET)).stored)).toMatchObject({ letter: 'D' });
  });

  it('serves grade history live and applies a refresh in simulation', async () => {
    const { risk } = demo();
    expect((await risk.gradeHistory(BASKET, '1M')).length).toBeGreaterThan(0);
    expect(await risk.refresh(BASKET)).toEqual({ kind: 'simulated' });
  });

  it('pushes scenario changes to risk watchers', () => {
    const { engine, risk } = demo();
    const { seen } = collect(risk.watchRisk(BASKET));
    engine.apply({ kind: 'storm' });
    expect(seen.map((r) => r.stored?.notch)).toEqual([7, 10]);
  });
});
