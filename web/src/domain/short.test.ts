import { describe, expect, it } from 'vitest';
import { illustrativeShortTerms, shortPreview } from './short';

const base = { notch: 7, collateral: 1_000, size: 0.3, entryNav: 900, move: 0.1, days: 30 } as const;

describe('illustrativeShortTerms', () => {
  it('is labelled and gets stricter as the grade worsens', () => {
    const a = illustrativeShortTerms(1);
    const d = illustrativeShortTerms(10);
    expect(a.label).toBe('Illustrative');
    expect(a.maxLtv).toBeGreaterThan(d.maxLtv);
    expect(a.borrowApr).toBeLessThan(d.borrowApr);
  });

  it('is deterministic', () => {
    expect(illustrativeShortTerms(7)).toEqual(illustrativeShortTerms(7));
    expect(illustrativeShortTerms(7)).toEqual({ label: 'Illustrative', maxLtv: 0.49, borrowApr: 0.11 });
  });
});

describe('shortPreview', () => {
  it('prices debt, borrow cost and P&L in USDG from basket tokens and NAV', () => {
    const p = shortPreview(base);
    expect(p.borrowCost).toBeCloseTo((0.3 * 900 * 0.11 * 30) / 365, 10);
    expect(p.pnlIfDown).toBeCloseTo(27 - p.borrowCost, 10);
    expect(p.pnlIfUp).toBeCloseTo(-27 - p.borrowCost, 10);
  });

  it('opens at 27% LTV and liquidates at max LTV times collateral per token', () => {
    const p = shortPreview(base);
    expect(p.ltv).toBeCloseTo(0.27, 10);
    expect(p.liquidationNav).toBeCloseTo(0.49 * 1_000 / 0.3, 8);
  });

  it('is not openable above the max LTV or without collateral or size', () => {
    expect(shortPreview({ ...base, size: 1 })).toMatchObject({ openable: false, liquidationNav: 490 });
    expect(shortPreview({ ...base, size: 1 }).ltv).toBeCloseTo(0.9, 10);
    expect(shortPreview({ ...base, collateral: 0 })).toMatchObject({ openable: false, ltv: null, liquidationNav: null });
    expect(shortPreview({ ...base, size: 0 })).toMatchObject({ openable: false, liquidationNav: null, borrowCost: 0 });
  });
});
