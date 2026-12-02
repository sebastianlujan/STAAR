import { describe, expect, it, vi } from 'vitest';
import type { Ports } from '../ports/ports';
import type { SeatFeature } from '../ports/seat';
import { BASKET, NOW, createFakePorts, createFakeScenario, createFakeSeat, createFakeShortMarket, sampleNav } from './fakes';

describe('fakes', () => {
  it('implement every port with unavailable capabilities and inert writes', async () => {
    const ports: Ports = createFakePorts();
    expect(ports.marketData.capability('liveNav')).toBe('unavailable');
    expect(ports.risk.capability('gradeHistory')).toBe('unavailable');
    expect(ports.pool.capability('addRemove')).toBe('unavailable');
    expect(ports.trade.capability('long')).toBe('unavailable');
    expect(await ports.risk.refresh(BASKET)).toEqual({ kind: 'unavailable' });
    expect(await ports.shortMarket.positions(BASKET)).toEqual([]);
    expect((await ports.marketData.readNav(BASKET)).navWad).toBe(sampleNav.navWad);
  });

  it('flip a capability in the adapter with no change for the caller', async () => {
    const feature: SeatFeature = 'bid';
    const caller = async (seat: Ports['seat']) => ({ state: seat.capability(feature), tx: await seat.bid(BASKET, 1n) });
    expect(await caller(createFakeSeat())).toEqual({ state: 'unavailable', tx: { kind: 'unavailable' } });
    expect(await caller(createFakeSeat({ bid: 'live' }, { kind: 'simulated' }))).toEqual({ state: 'live', tx: { kind: 'simulated' } });
    expect(createFakeShortMarket({ short: 'preview' }).capability('short')).toBe('preview');
  });

  it('emit the current value, then updates, until unsubscribed', () => {
    const seat = createFakeSeat();
    const seen: number[] = [];
    const stop = seat.watchSeat(BASKET)((value) => seen.push(value.now), vi.fn());
    seat.seat.set({ ...seat.seat.get(), now: NOW + 1 });
    stop();
    seat.seat.set({ ...seat.seat.get(), now: NOW + 2 });
    expect(seen).toEqual([NOW, NOW + 1]);
  });

  it('record scenario events', () => {
    const scenario = createFakeScenario();
    scenario.apply({ kind: 'storm' });
    expect(scenario.applied).toEqual([{ kind: 'storm' }]);
  });
});
