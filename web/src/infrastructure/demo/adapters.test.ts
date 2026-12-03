import { describe, expect, it, vi } from 'vitest';
import { gradeViewOf } from '../../domain/grade';
import { WAD } from '../../domain/wad';
import { BASKET, DEMO_START, USDG } from './basket';
import { createDemoAdapters } from './index';

function demo(seed = 42) {
  let tick = () => undefined as void;
  const adapters = createDemoAdapters({ seed, schedule: (run) => ((tick = run), () => undefined) });
  adapters.marketData.watchNav(BASKET)(() => undefined, vi.fn());
  return { ...adapters, tick: () => tick() };
}

describe('capability matrix', () => {
  it('matches the P0 table for pool, seat and trade', () => {
    const { pool, seat, trade } = demo();
    expect(pool.capability('addRemove')).toBe('preview');
    expect(['bid', 'settle', 'claim', 'payOutRent', 'keeperRewards'].map((f) => seat.capability(f as 'bid'))).toEqual(['preview', 'preview', 'preview', 'preview', 'unavailable']);
    expect([trade.capability('long'), trade.capability('mintRedeem')]).toEqual(['live', 'preview']);
  });
});

describe('seat', () => {
  it('seats a curator on settleSeat and releases on endTerm; writes stay inert', async () => {
    const { seat, scenario } = demo();
    expect((await seat.readSeat(BASKET)).manager).toBeNull();
    scenario.apply({ kind: 'settleSeat' });
    const seated = await seat.readSeat(BASKET);
    expect(seated.manager).not.toBeNull();
    expect(seated.term?.end).toBe(DEMO_START + 86_400);
    scenario.apply({ kind: 'endTerm' });
    expect((await seat.readSeat(BASKET)).manager).toBeNull();
    expect(await seat.bid(BASKET, 1n)).toEqual({ kind: 'unavailable' });
  });

  it('pushes a seat change to its watchers', () => {
    const { seat, scenario } = demo();
    const seen: (string | null)[] = [];
    seat.watchSeat(BASKET)((s) => seen.push(s.manager), vi.fn());
    scenario.apply({ kind: 'settleSeat' });
    expect(seen.map((m) => m !== null)).toEqual([false, true]);
  });
});

describe('trade and pool', () => {
  it('quotes a simulated swap with price impact and never sends a transaction', async () => {
    const { trade, pool } = demo();
    const request = { basket: BASKET, side: 'buy', amountIn: 1_000n * 10n ** 6n } as const;
    const quote = await trade.quote(request);
    expect(quote).toMatchObject({ venue: 'simulated', tokenIn: USDG });
    expect(quote.amountOut).toBeLessThan(quote.spotAmountOut);
    expect((await trade.quote({ ...request, side: 'sell', amountIn: WAD })).tokenOut).toEqual(USDG);
    expect(await trade.swap(request, 0n)).toEqual({ kind: 'simulated' });
    expect(await pool.addLiquidity({ basket: BASKET, tickLower: -60, tickUpper: 60, amount0Max: 1n, amount1Max: 1n })).toEqual({ kind: 'simulated' });
  });

  it('prices the pool from the live NAV', async () => {
    const { pool } = demo();
    const snapshot = await pool.readPool(BASKET);
    expect(snapshot.currencies.map((c) => c.symbol)).toEqual(['TECH', 'USDG']);
    expect(snapshot.sqrtPriceX96).toBeGreaterThan(0n);
    expect(snapshot.tick).toBeLessThan(0);
  });
});

describe('scenario', () => {
  it('drives the risk port and emits the current state first', async () => {
    const { risk, scenario } = demo();
    const states: number[] = [];
    scenario.watch((s) => states.push(s.vol), vi.fn());
    scenario.apply({ kind: 'storm' });
    expect(states).toEqual([0.24, 0.65]);
    expect(gradeViewOf((await risk.readRisk(BASKET)).stored)).toMatchObject({ letter: 'D' });
  });

  it('advances five days with an upgrade pending, then lands the better grade after a refresh', async () => {
    const { risk, scenario } = demo();
    scenario.apply({ kind: 'storm' });
    scenario.apply({ kind: 'calm' });
    expect((await risk.readRisk(BASKET)).stored).toMatchObject({ notch: 10, pendingNotch: 7 });
    scenario.apply({ kind: 'advanceDays', days: 5 });
    scenario.apply({ kind: 'refresh' });
    expect(gradeViewOf((await risk.readRisk(BASKET)).stored)).toMatchObject({ letter: 'C' });
  });
});

describe('factory', () => {
  it('lists every demo leg but the market factor, and simulates a create into the session list', async () => {
    const { factory } = demo();
    const assets = await factory.listAssets();
    expect(assets.map((a) => a.token.symbol)).not.toContain('SPY');
    expect(assets.every((a) => a.priceWad !== null && a.priceWad > 0n)).toBe(true);
    const [qqq] = assets;
    expect(await factory.createBasket([qqq?.token.address ?? '0x'], [WAD], 'Mine', 'MINE')).toEqual({ kind: 'simulated' });
    expect(factory.simulated()).toEqual([{ address: '0x0000000000000000000000000000000000000c01', symbol: 'MINE', legs: [{ token: qqq?.token, units: WAD }] }]);
  });
});
