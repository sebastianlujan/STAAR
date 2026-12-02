import { describe, expect, it } from 'vitest';
import { BASKET, NOW, createFakeMarketData, createFakeRisk, sampleNav, sampleRisk } from '../../application/testing/fakes';
import { WAD } from '../../domain/wad';
import { createPreviewShortMarket } from './shortMarket';

const USDG_UNIT = 10n ** 6n;

const build = () => {
  const risk = createFakeRisk();
  const marketData = createFakeMarketData();
  return { risk, marketData, short: createPreviewShortMarket({ risk, marketData }) };
};

describe('preview short market', () => {
  it('is a preview with no transaction path and no positions', async () => {
    const { short } = build();
    expect(short.capability('short')).toBe('preview');
    expect(await short.open(BASKET, 1n, 1n)).toEqual({ kind: 'unavailable' });
    expect(await short.close('1')).toEqual({ kind: 'unavailable' });
    expect(await short.positions(BASKET)).toEqual([]);
  });

  it('quotes from the injected grade and NAV with the illustrative terms of that notch', async () => {
    const { short } = build();
    const quote = await short.quoteOpen(BASKET, 1_000n * USDG_UNIT, 1_000n * WAD);
    expect(quote).toEqual({
      borrowRateApr: 0.11,
      maxLtv: 0.49,
      entryNav: sampleNav.navWad,
      liquidationNav: 441n * WAD,
      gradeFee: 310,
    });
  });

  it('follows the grade the risk port reports', async () => {
    const { risk, short } = build();
    risk.risk.set({ ...sampleRisk, now: NOW, onchain: { notch: 10, frozen: false } });
    const quote = await short.quoteOpen(BASKET, 1_000n * USDG_UNIT, 1_000n * WAD);
    expect(quote).toMatchObject({ maxLtv: 0.4, gradeFee: 1004 });
    expect(quote.borrowRateApr).toBe(0.14);
  });

  it('quotes a zero liquidation level when nothing is sized', async () => {
    const { short } = build();
    expect((await short.quoteOpen(BASKET, 0n, 0n)).liquidationNav).toBe(0n);
  });
});
