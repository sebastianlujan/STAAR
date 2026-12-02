import { describe, expect, it } from 'vitest';
// @ts-expect-error the prototype module ships no types
import * as model from '../../grade-card/model.mjs';
import { feeCurrencyOf, feeOf, feeOn, feePercent, feeText, feeRecipientOf, lpFeeOf, calibratedFeeSchedule } from './fee';

const SEAT = '0x00000000000000000000000000000000000000a1';
const NONE = '0x0000000000000000000000000000000000000000';

describe('fee', () => {
  it('prices a C basket at 0.031%, so 2,500 USDG pays 0.775 USDG', () => {
    const pips = feeOf(calibratedFeeSchedule, 7);
    expect(feePercent(pips)).toBe(0.031);
    expect(feeOn(2_500_000_000n, pips)).toBe(775_000n);
  });

  it('runs the calibrated ladder from 0.01% to 0.15% and rejects an unknown notch', () => {
    expect([feeOf(calibratedFeeSchedule, 0), feeOf(calibratedFeeSchedule, 11)]).toEqual([100, 1500]);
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

  it('prints every fee with three decimals', () => {
    expect([100, 130, 310, 1004].map((pips) => feeText(pips))).toEqual(['0.010%', '0.013%', '0.031%', '0.100%']);
  });
});
