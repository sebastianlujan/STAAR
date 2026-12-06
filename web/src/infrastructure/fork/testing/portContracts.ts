import { describe, expect, it } from 'vitest';
import type { Capability, Watch } from '../../../application/ports/capability';
import type { MarketDataPort } from '../../../application/ports/marketData';
import type { PoolPort } from '../../../application/ports/pool';
import type { RiskFeature, RiskPort } from '../../../application/ports/risk';
import type { SeatFeature, SeatPort } from '../../../application/ports/seat';
import type { TradePort } from '../../../application/ports/trade';
import type { Address } from '../../../domain/types';

const CAPABILITIES: readonly Capability[] = ['unavailable', 'preview', 'live'];

const RISK_FEATURES: readonly RiskFeature[] = ['refresh', 'recordPrices', 'gradeHistory', 'distanceToDefault', 'calibratedFees', 'mainnet'];

const SEAT_FEATURES: readonly SeatFeature[] = ['bid', 'settle', 'claim', 'payOutRent', 'keeperRewards'];
const WRITES = ['unavailable', 'simulated'];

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
      expect((['liveNav', 'history', 'shelf', 'benchmark'] as const).map((f) => port.capability(f)).every((c) => CAPABILITIES.includes(c))).toBe(true);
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

    it('returns each leg oldest first, one series per leg', async () => {
      const legs = await make().legHistory(basket, '1D');
      for (const leg of legs) {
        expect(leg.symbol).not.toBe('');
        expect(leg.points.map((p) => p.t)).toEqual([...leg.points.map((p) => p.t)].sort((a, b) => a - b));
      }
    });

    it('returns the market benchmark oldest first', async () => {
      const points = await make().marketHistory('1D');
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

export function poolContract(name: string, make: () => PoolPort, basket: Address) {
  describe(`${name} pool port`, () => {
    it('reads the pool of a basket and sends nothing', async () => {
      const port = make();
      expect(CAPABILITIES).toContain(port.capability('addRemove'));
      expect((await port.readPool(basket)).basket).toBe(basket);
      expect(WRITES).toContain((await port.removeLiquidity(1n, 1n)).kind);
    });
  });
}

export function seatContract(name: string, make: () => SeatPort, basket: Address, owner: Address) {
  describe(`${name} seat port`, () => {
    it('reads the seat and an account, and sends nothing', async () => {
      const port = make();
      expect(SEAT_FEATURES.every((f) => CAPABILITIES.includes(port.capability(f)))).toBe(true);
      expect((await port.readSeat(basket)).basket).toBe(basket);
      expect((await first(port.watchSeat(basket))).basket).toBe(basket);
      expect((await port.readAccount(basket, owner)).claims).toHaveLength(2);
      expect(WRITES).toContain((await port.bid(basket, 1n)).kind);
      expect(WRITES).toContain((await port.withdrawRefund()).kind);
    });
  });
}

export function tradeContract(name: string, make: () => TradePort, basket: Address) {
  describe(`${name} trade port`, () => {
    it('quotes both sides and sends nothing', async () => {
      const port = make();
      expect(CAPABILITIES).toContain(port.capability('long'));
      const buy = await port.quote({ basket, side: 'buy', amountIn: 1_000_000n });
      const sell = await port.quote({ basket, side: 'sell', amountIn: 1_000_000n });
      expect([buy.tokenIn.address === sell.tokenOut.address, buy.tokenOut.address === sell.tokenIn.address]).toEqual([true, true]);
      expect(WRITES).toContain((await port.swap({ basket, side: 'buy', amountIn: 1n }, 0n)).kind);
      expect((await port.mint(basket, 1n)).kind).not.toBe('sent');
    });
  });
}
