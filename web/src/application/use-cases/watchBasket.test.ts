import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { BASKET, NOW, createFakePorts, sampleNav, sampleRisk } from '../testing/fakes';
import { navViewOf, watchBasketNav } from './watchBasketNav';
import { watchBasketRisk } from './watchBasketRisk';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const history = { points: [{ t: NOW - 3600, navWad: 800n * WAD }], startsAt: NOW - 86_400, truncated: false, step: true };

describe('navViewOf', () => {
  it('measures change against the base and age against the oldest leg', () => {
    const legs = [{ symbol: 'A', priceWad: WAD, updatedAt: NOW - 120 }, { symbol: 'B', priceWad: WAD, updatedAt: NOW - 30 }];
    const view = navViewOf('TECH', { ...sampleNav, legs }, 800n * WAD);
    expect(view).toMatchObject({ symbol: 'TECH', ageSeconds: 120, changeWad: WAD / 8n });
  });

  it('has no change or age without a base or leg times', () => {
    expect(navViewOf('TECH', sampleNav, null)).toMatchObject({ changeWad: null, ageSeconds: null });
  });
});

describe('watchBasketNav', () => {
  it('emits the symbol and NAV, then the change once the 1D base arrives', async () => {
    const ports = createFakePorts();
    ports.marketData.history = async () => history;
    const seen: (bigint | null)[] = [];
    const stop = watchBasketNav(ports, BASKET)((view) => seen.push(view.changeWad), () => undefined);
    await tick();
    expect(seen.at(-1)).toBe(WAD / 8n);
    stop();
  });

  it('keeps emitting NAV when history fails', async () => {
    const ports = createFakePorts();
    ports.marketData.history = async () => Promise.reject(new Error('slow'));
    const seen: unknown[] = [];
    const stop = watchBasketNav(ports, BASKET)((view) => seen.push(view.navWad), () => undefined);
    await tick();
    expect(seen).toEqual([900n * WAD]);
    stop();
  });

  it('reports an unknown basket', async () => {
    const errors: string[] = [];
    const stop = watchBasketNav(createFakePorts(), '0x0000000000000000000000000000000000000999')(() => undefined, (e) => errors.push(e.kind));
    await tick();
    expect(errors).toEqual(['invalid']);
    stop();
  });
});

describe('watchBasketRisk', () => {
  it('maps risk snapshots to a view with the pending upgrade', async () => {
    const ports = createFakePorts();
    ports.risk.readRisk = async () => sampleRisk;
    const stored = { notch: 7 as const, frozen: false, pendingNotch: 4 as const, pendingSince: NOW - 86_400, pokedAt: NOW };
    const seen: unknown[] = [];
    watchBasketRisk({ risk: { ...ports.risk, watchRisk: () => (on) => (on({ ...sampleRisk, stored }), () => undefined) } }, BASKET)((v) => seen.push(v), () => undefined);
    expect(seen[0]).toMatchObject({ grade: { letter: 'C' }, pending: { letter: 'B', remaining: 345_600, estimate: false } });
  });
});
