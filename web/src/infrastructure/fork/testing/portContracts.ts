import { describe, expect, it } from 'vitest';
import type { Capability, Watch } from '../../../application/ports/capability';
import type { MarketDataPort } from '../../../application/ports/marketData';
import type { Address } from '../../../domain/types';

const CAPABILITIES: readonly Capability[] = ['unavailable', 'preview', 'live'];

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
