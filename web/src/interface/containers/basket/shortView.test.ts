import { describe, expect, it } from 'vitest';
import { shortCtaOf, shortRowsOf } from './shortView';

describe('shortView', () => {
  it('lists the illustrative terms with the grade fee from the domain', () => {
    const rows = shortRowsOf({ borrowRateApr: 0.07, maxLtv: 0.49, entryNav: 900n * 10n ** 18n, liquidationNav: 1_400n * 10n ** 18n, gradeFee: 310 });
    expect(rows).toEqual([
      ['Max LTV', '49%'],
      ['Borrow rate', '7.0% APR'],
      ['Entry value / share', '$900.00'],
      ['Liquidation value / share', '$1,400.00'],
      ['Grade fee', '0.031%'],
    ]);
  });

  it('enables the call to action only when the capability is live', () => {
    expect(shortCtaOf('preview')).toEqual({ label: 'Coming soon', disabled: true });
    expect(shortCtaOf('unavailable').disabled).toBe(true);
    expect(shortCtaOf('live')).toEqual({ label: 'Open short', disabled: false });
  });
});
