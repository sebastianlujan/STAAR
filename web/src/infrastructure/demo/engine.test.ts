import { describe, expect, it, vi } from 'vitest';
import { viewOf } from '../../domain/scenario';
import { anchorPrices } from './market';
import { createDemoEngine, type Schedule } from './engine';

const CLOSED = 1_796_212_800;
const OPEN = CLOSED + 2 * 3600;

const run = (seed: number, now: number, ticks: number) => {
  const engine = createDemoEngine({ seed, now });
  for (let i = 0; i < ticks; i++) engine.tick();
  return engine.snapshot();
};

describe('seeded determinism', () => {
  it('gives the same state for seed 42 twice and another for seed 43', () => {
    expect(run(42, OPEN, 300)).toEqual(run(42, OPEN, 300));
    expect(run(43, OPEN, 300).prices).not.toEqual(run(42, OPEN, 300).prices);
  });
});

describe('market hours', () => {
  it('stays flat and closed outside the session', () => {
    const snapshot = run(42, CLOSED, 100);
    expect(snapshot.marketOpen).toBe(false);
    expect(snapshot.prices).toEqual(anchorPrices);
    expect(snapshot.updatedAt).toBe(CLOSED);
  });

  it('moves and stamps the update time while open', () => {
    const snapshot = run(42, OPEN, 10);
    expect(snapshot.marketOpen).toBe(true);
    expect(snapshot.prices).not.toEqual(anchorPrices);
    expect(snapshot.updatedAt).toBe(OPEN + 10);
  });
});

describe('ticker', () => {
  it('runs every second only while there are subscribers', () => {
    const stop = vi.fn();
    const schedule = vi.fn<Schedule>(() => stop);
    const engine = createDemoEngine({ seed: 42, now: OPEN, schedule });
    expect(schedule).not.toHaveBeenCalled();
    const first = engine.subscribe(() => undefined);
    const second = engine.subscribe(() => undefined);
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(schedule.mock.calls[0]?.[1]).toBe(1000);
    first();
    expect(stop).not.toHaveBeenCalled();
    second();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('notifies subscribers on each tick', () => {
    const engine = createDemoEngine({ seed: 42, now: OPEN, schedule: () => () => undefined });
    const seen: number[] = [];
    engine.subscribe((s) => seen.push(s.now));
    engine.tick();
    engine.tick();
    expect(seen).toEqual([OPEN + 1, OPEN + 2]);
  });
});

describe('scenario injection', () => {
  it('a storm grades the basket D at once and a calm only queues the upgrade', () => {
    const engine = createDemoEngine({ seed: 42, now: OPEN });
    engine.apply({ kind: 'storm' });
    expect(viewOf(engine.snapshot().scenario).grade).toMatchObject({ kind: 'graded', letter: 'D' });
    engine.apply({ kind: 'calm' });
    expect(viewOf(engine.snapshot().scenario).pending).not.toBeNull();
  });

  it('a stale feed stops the prices, then refresh freezes and resolve clears', () => {
    const engine = createDemoEngine({ seed: 42, now: OPEN });
    engine.tick();
    const before = engine.snapshot();
    engine.apply({ kind: 'staleFeed' });
    engine.tick();
    expect(engine.snapshot().prices).toEqual(before.prices);
    expect(engine.snapshot().updatedAt).toBe(before.updatedAt);
    engine.apply({ kind: 'refresh' });
    expect(viewOf(engine.snapshot().scenario).freeze.state).toBe('frozen');
    engine.apply({ kind: 'resolve' });
    expect(viewOf(engine.snapshot().scenario).freeze.state).toBe('cleared');
    engine.tick();
    expect(engine.snapshot().updatedAt).toBe(OPEN + 3);
  });

  it('advancing days moves the clock and lands a pending upgrade on refresh', () => {
    const engine = createDemoEngine({ seed: 42, now: OPEN });
    engine.apply({ kind: 'storm' });
    engine.apply({ kind: 'calm' });
    engine.apply({ kind: 'advanceDays', days: 5 });
    engine.apply({ kind: 'refresh' });
    expect(engine.snapshot().now).toBe(OPEN + 5 * 86_400);
    expect(viewOf(engine.snapshot().scenario)).toMatchObject({ pending: null, grade: { letter: 'C' } });
  });

  it('ignores the seat events the scenario does not model', () => {
    const engine = createDemoEngine({ seed: 42, now: OPEN });
    const before = engine.snapshot().scenario;
    engine.apply({ kind: 'settleSeat' });
    engine.apply({ kind: 'endTerm' });
    expect(engine.snapshot().scenario).toEqual(before);
  });
});
