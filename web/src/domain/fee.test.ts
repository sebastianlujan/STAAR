import { describe, expect, it } from 'vitest';
// @ts-expect-error the prototype module ships no types
import * as model from '../../grade-card/model.mjs';
import { feeCurrencyOf, feeOf, feeOn, feePercent, feeRecipientOf, lpFeeOf, placeholderFeeSchedule } from './fee';

const SEAT = '0x00000000000000000000000000000000000000a1';
const NONE = '0x0000000000000000000000000000000000000000';

describe('fee', () => {
  it('prices a C basket at 0.40%, so 2,500 USDG pays 10 USDG', () => {
    const pips = feeOf(placeholderFeeSchedule, 7);
    expect(feePercent(pips)).toBe(0.4);
    expect(feeOn(2_500_000_000n, pips)).toBe(10_000_000n);
  });

  it('runs the placeholder ladder from 0.05% to 0.60% and rejects an unknown notch', () => {
    expect([feeOf(placeholderFeeSchedule, 0), feeOf(placeholderFeeSchedule, 11)]).toEqual([500, 6000]);
    expect(() => feeOf([], 3)).toThrow(RangeError);
  });

  it('matches the prototype percent and preview', () => {
    expect(feePercent(5500)).toBe(model.feePercent(5500));
    expect(Number(feeOn(1_000_000n, 5500))).toBe(model.feePreview('1000000', 5500));
  });

  it('sends the whole fee to the seat holder as output claims while seated', () => {
    expect([feeRecipientOf(NONE), feeRecipientOf(SEAT)]).toEqual(['lps', 'seatHolder']);
    expect([lpFeeOf(4000, false), lpFeeOf(4000, true)]).toEqual([4000, 0]);
    expect([feeCurrencyOf(false), feeCurrencyOf(true)]).toEqual(['input', 'output']);
  });
});
