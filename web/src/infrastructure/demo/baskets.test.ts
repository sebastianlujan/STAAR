import { describe, expect, it } from 'vitest';
import { basketInfoOf } from '../../domain/basketInfo';
import { gradeViewOf } from '../../domain/grade';
import type { Address } from '../../domain/types';
import { USDG } from './basket';
import { createDemoAdapters } from './index';

const LEGS = {
  TECH: ['QQQ', 'NVDA', 'TSLA'],
  MEGA: ['AAPL', 'MSFT', 'AMZN', 'GOOGL', 'META'],
  CHIPS: ['NVDA', 'AMD', 'TSM', 'ASML', 'MU'],
  BALLAST: ['SGOV', 'SLV'],
  MOONSHOT: ['IONQ', 'RGTI', 'RKLB', 'MSTR', 'COIN'],
};

async function shelf() {
  const demo = createDemoAdapters({ seed: 42, schedule: () => () => undefined });
  const baskets = await demo.marketData.listBaskets();
  const bySymbol = Object.fromEntries(baskets.map((b) => [b.symbol, b.address])) as Record<keyof typeof LEGS, Address>;
  const letters = async () => {
    const entries = await Promise.all(baskets.map(async (b) => [b.symbol, gradeViewOf((await demo.risk.readRisk(b.address)).stored)] as const));
    return Object.fromEntries(entries.map(([symbol, grade]) => [symbol, grade.kind === 'graded' ? grade.letter : null]));
  };
  return { ...demo, baskets, bySymbol, letters };
}

describe('demo shelf', () => {
  it('lists five distinct baskets with their legs, each with display metadata', async () => {
    const { baskets } = await shelf();
    expect(Object.fromEntries(baskets.map((b) => [b.symbol, b.legs.map((l) => l.token.symbol)]))).toEqual(LEGS);
    expect(new Set(baskets.map((b) => b.address)).size).toBe(5);
    expect(baskets.every((b) => basketInfoOf(b.symbol) !== null)).toBe(true);
  });

  it('grades the baskets from calm to wild with the domain grade math', async () => {
    const { letters } = await shelf();
    expect(await letters()).toEqual({ TECH: 'C', MEGA: 'B', CHIPS: 'C', BALLAST: 'A', MOONSHOT: 'D' });
  });

  it('moves every basket through the market factor in a storm, so the calm end stays calm', async () => {
    const { scenario, letters } = await shelf();
    scenario.apply({ kind: 'storm' });
    expect(await letters()).toEqual({ TECH: 'D', MEGA: 'D', CHIPS: 'D', BALLAST: 'A', MOONSHOT: 'D' });
  });

  it('prices, quotes and pools each basket as its own token', async () => {
    const { bySymbol, marketData, pool, trade, seat } = await shelf();
    const [ballast, moonshot] = [bySymbol.BALLAST, bySymbol.MOONSHOT];
    const navs = await Promise.all([ballast, moonshot].map(async (b) => (await marketData.readNav(b)).navWad));
    expect(navs[0]).not.toBe(navs[1]);
    expect((await pool.readPool(ballast)).currencies.map((c) => c.symbol)).toEqual(['BALLAST', 'USDG']);
    expect((await trade.quote({ basket: moonshot, side: 'buy', amountIn: 10n ** 6n })).tokenOut.symbol).toBe('MOONSHOT');
    expect((await trade.quote({ basket: moonshot, side: 'sell', amountIn: 10n ** 18n })).tokenOut).toEqual(USDG);
    expect((await seat.readSeat(ballast)).basket).toBe(ballast);
    expect((await marketData.legHistory(ballast, '1W')).map((s) => s.symbol)).toEqual(LEGS.BALLAST);
  });

  it('refuses a basket it does not hold', async () => {
    const { marketData } = await shelf();
    await expect(marketData.readNav('0x0000000000000000000000000000000000000bad')).rejects.toThrow('unknown demo basket');
  });
});
