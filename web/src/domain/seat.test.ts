import { describe, expect, it } from 'vitest';
import { feeOf, calibratedFeeSchedule } from './fee';
import type { Address } from './types';
import {
  AUCTION_SECONDS,
  TERM_SECONDS,
  USDG_UNIT,
  bidCheck,
  bidEndOf,
  breakEvenVolume,
  curatorPnl,
  epochOf,
  isSeated,
  floorOf,
  minNextBid,
  calibratedRentFloors,
  rentDue,
  rentVested,
} from './seat';

const ZERO: Address = '0x0000000000000000000000000000000000000000';
const ALICE: Address = '0x00000000000000000000000000000000000000a1';
const usdg = (n: number): bigint => BigInt(Math.round(n * 10)) * (USDG_UNIT / 10n);
const noTerm = { manager: ZERO, end: 0 };
const noAuction = { bidder: ZERO, end: 0, amount: 0n };
const open = epochOf({ bidder: ALICE, end: 1_000, amount: usdg(100) }, noTerm, 500);

describe('rent floors', () => {
  it('follow the calibrated table from 10 to 150 USDG a day', () => {
    expect(calibratedRentFloors).toHaveLength(12);
    expect(calibratedRentFloors[0]).toBe(usdg(10));
    expect(calibratedRentFloors[4]).toBe(usdg(12.7));
    expect(calibratedRentFloors[11]).toBe(usdg(150));
  });
});

describe('epochOf', () => {
  it('walks idle, open, ended and term', () => {
    expect(epochOf(noAuction, noTerm, 10)).toEqual({ kind: 'idle' });
    expect(open).toEqual({ kind: 'open', end: 1_000, high: usdg(100), bidder: ALICE });
    expect(epochOf({ bidder: ALICE, end: 1_000, amount: 5n }, noTerm, 1_000)).toEqual({ kind: 'ended', high: 5n, bidder: ALICE });
    expect(epochOf(noAuction, { manager: ALICE, end: 2_000 }, 1_999)).toEqual({ kind: 'term', manager: ALICE, end: 2_000 });
  });

  it('lets the term end exactly at its end time', () => {
    expect(epochOf(noAuction, { manager: ALICE, end: 2_000 }, 2_000)).toEqual({ kind: 'idle' });
  });
});

describe('minNextBid and bidCheck', () => {
  it('requires 1.05 x the high bid over a lower floor', () => {
    expect(minNextBid(usdg(40), usdg(100))).toBe(usdg(105));
    expect(minNextBid(usdg(40), 0n)).toBe(usdg(40));
    expect(minNextBid(usdg(200), usdg(100))).toBe(usdg(200));
  });

  it('rounds the increment up', () => {
    expect(minNextBid(0n, 1n)).toBe(2n);
  });

  it('rejects 104 and accepts 105 against a high bid of 100 and a floor of 40', () => {
    expect(bidCheck(open, usdg(40), false, usdg(104))).toEqual({ ok: false, reason: 'below-minimum' });
    expect(bidCheck(open, usdg(40), false, usdg(105))).toEqual({ ok: true });
  });

  it('checks the floor on an idle seat', () => {
    expect(bidCheck({ kind: 'idle' }, usdg(40), false, usdg(39))).toEqual({ ok: false, reason: 'below-minimum' });
    expect(bidCheck({ kind: 'idle' }, usdg(40), false, usdg(40))).toEqual({ ok: true });
  });

  it('reverts during a term, a freeze and after the end, in contract order', () => {
    const term = { kind: 'term', manager: ALICE, end: 9 } as const;
    expect(bidCheck(term, 1n, true, 99n)).toEqual({ ok: false, reason: 'term-active' });
    expect(bidCheck(open, 1n, true, 99n)).toEqual({ ok: false, reason: 'frozen' });
    expect(bidCheck({ kind: 'ended', high: 1n, bidder: ALICE }, 1n, false, 99n)).toEqual({ ok: false, reason: 'auction-ended' });
  });
});

describe('bidEndOf', () => {
  it('starts a 15 minute auction on the first bid', () => {
    expect(bidEndOf({ kind: 'idle' }, 100)).toBe(100 + AUCTION_SECONDS);
  });

  it('resets a late bid to now + 5 minutes and leaves an early bid alone', () => {
    expect(bidEndOf(open, 600)).toBe(1_000);
    expect(bidEndOf(open, 900)).toBe(1_200);
  });
});

describe('rentDue', () => {
  const state = { rent: usdg(24), carry: 0n, donated: 0n, termEnd: TERM_SECONDS, lastDrip: 0 };

  it('pays at most one hour of rent per call', () => {
    expect(rentDue(state, 7_200)).toBe(usdg(1));
  });

  it('is limited to what has vested', () => {
    expect(rentDue({ ...state, lastDrip: 0 }, 3_600)).toBe(usdg(1));
    expect(rentDue({ ...state, donated: usdg(1) }, 3_600)).toBe(0n);
  });

  it('is zero with no rent and drains carry first', () => {
    expect(rentDue({ rent: 0n, carry: 0n, donated: 0n, termEnd: 0, lastDrip: 0 }, 5_000)).toBe(0n);
    expect(rentDue({ rent: 0n, carry: usdg(48), donated: 0n, termEnd: 0, lastDrip: 0 }, 5_000)).toBe(usdg(2));
  });
});

describe('curator economics', () => {
  it('breaks even at about 100,000 USDG a day at every grade', () => {
    for (let notch = 0; notch < 12; notch += 1) {
      const rent = calibratedRentFloors[notch] ?? 0n;
      expect(breakEvenVolume(rent, feeOf(calibratedFeeSchedule, notch as 0))).toBe(usdg(100_000));
    }
  });

  it('is signed around break-even', () => {
    expect(curatorPnl(usdg(10), usdg(100_000), 100)).toBe(0n);
    expect(curatorPnl(usdg(10), usdg(200_000), 100)).toBe(usdg(10));
    expect(curatorPnl(usdg(10), 0n, 100)).toBe(-usdg(10));
  });
});

describe('rentVested', () => {
  const end = 1_000_000;
  it('streams linearly across the term and clamps at both ends', () => {
    expect(rentVested(86_400n, end, end - TERM_SECONDS / 2)).toBe(43_200n);
    expect(rentVested(86_400n, end, end + 10)).toBe(86_400n);
    expect(rentVested(86_400n, end, end - TERM_SECONDS - 10)).toBe(0n);
  });
});

describe('floorOf', () => {
  it('takes the larger of the grade floor and the LVR rent', () => {
    expect(floorOf(10n, 25n)).toEqual({ amount: 25n, source: 'lvr' });
    expect(floorOf(30n, 25n)).toEqual({ amount: 30n, source: 'grade' });
  });

  it('falls back to the grade floor while the LVR view is missing', () => {
    expect(floorOf(10n, null)).toEqual({ amount: 10n, source: 'pending' });
  });

  it('adds the 5% increment after the first bid on top of the floor', () => {
    expect(minNextBid(floorOf(10n, 25n).amount, 100n)).toBe(105n);
    expect(minNextBid(floorOf(10n, 25n).amount, 0n)).toBe(25n);
  });

  it('is seated only while a term runs', () => {
    expect(isSeated(null, 100)).toBe(false);
    expect(isSeated({ manager: ZERO, end: 101 }, 100)).toBe(true);
    expect(isSeated({ manager: ZERO, end: 100 }, 100)).toBe(false);
  });
});
