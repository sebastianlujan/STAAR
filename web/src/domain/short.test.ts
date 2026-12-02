import { describe, expect, it } from 'vitest';
import { illustrativeShortTerms, shortPreview } from './short';

const base = { notch: 7, collateral: 1_000, size: 500, entryNav: 900, move: 0.1, days: 30 } as const;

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
  it('gains when the index falls and loses when it rises, minus borrow cost', () => {
    const p = shortPreview(base);
    expect(p.borrowCost).toBeCloseTo((500 * 0.11 * 30) / 365, 10);
    expect(p.pnlIfDown).toBeCloseTo(50 - p.borrowCost, 10);
    expect(p.pnlIfUp).toBeCloseTo(-50 - p.borrowCost, 10);
  });

  it('puts the liquidation level above entry where debt reaches the max LTV', () => {
    const p = shortPreview(base);
    expect(p.ltv).toBe(0.5);
    expect(p.liquidationNav).toBeCloseTo(900 * 0.49 * 2, 10);
  });

  it('is not openable above the max LTV or without collateral or size', () => {
    expect(shortPreview(base).openable).toBe(false);
    expect(shortPreview({ ...base, size: 400 }).openable).toBe(true);
    expect(shortPreview({ ...base, collateral: 0 })).toMatchObject({ openable: false, ltv: null, liquidationNav: null });
    expect(shortPreview({ ...base, size: 0 })).toMatchObject({ openable: false, liquidationNav: null, borrowCost: 0 });
  });
});
