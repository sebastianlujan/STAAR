import { describe, expect, it } from 'vitest';
import type { Capability, Watch } from '../../../application/ports/capability';
import type { MarketDataPort } from '../../../application/ports/marketData';
import type { RiskFeature, RiskPort } from '../../../application/ports/risk';
import type { Address } from '../../../domain/types';

const CAPABILITIES: readonly Capability[] = ['unavailable', 'preview', 'live'];

const RISK_FEATURES: readonly RiskFeature[] = ['refresh', 'recordPrices', 'gradeHistory', 'distanceToDefault', 'calibratedFees', 'mainnet'];

const first = <T>(watch: Watch<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const stop = watch(
      (value) => (queueMicrotask(() => stop()), resolve(value)),
      () => reject(new Error('watch failed')),
    );
  });

export function marketDataContract(name: string, make: () => MarketDataPort, basket: Address) {
  describe(`${name} market data port`, () => {
    it('reports a capability for every feature', () => {
      const port = make();
      expect((['liveNav', 'history', 'shelf'] as const).map((f) => port.capability(f)).every((c) => CAPABILITIES.includes(c))).toBe(true);
    });

    it('reads and watches the same basket', async () => {
      const port = make();
      expect((await port.readNav(basket)).basket).toBe(basket);
      expect((await first(port.watchNav(basket))).basket).toBe(basket);
    });

    it('returns history oldest first', async () => {
      const { points } = await make().history(basket, '1D');
      expect(points.map((p) => p.t)).toEqual([...points.map((p) => p.t)].sort((a, b) => a - b));
    });
  });
}

export function riskContract(name: string, make: () => RiskPort, basket: Address) {
  describe(`${name} risk port`, () => {
    it('reports a capability for every feature', () => {
      const port = make();
      expect(RISK_FEATURES.every((f) => CAPABILITIES.includes(port.capability(f)))).toBe(true);
    });

    it('reads a grade with a fee for every notch', async () => {
      const read = await make().readRisk(basket);
      expect(read.basket).toBe(basket);
      expect(read.fees).toHaveLength(12);
      expect(read.onchain.notch).toBeGreaterThanOrEqual(0);
      expect((await first(make().watchRisk(basket))).basket).toBe(basket);
    });

    it('never sends a transaction', async () => {
      expect((await make().refresh(basket)).kind).not.toBe('sent');
      expect(Array.isArray(await make().gradeHistory(basket, '1M'))).toBe(true);
    });
  });
}
