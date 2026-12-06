import { describe, expect, it } from 'vitest';
import { USDG, BASKET, samplePool } from '../../../application/testing/fakes';
import type { CurateRow } from '../../../application/use-cases/listCurate';
import { bidViewOf, breakEvenOf, initialBidAmount } from './bidView';

const unit = 10n ** 6n;
const row = (epoch: CurateRow['epoch'], frozen = false): CurateRow => ({
  address: BASKET,
  symbol: 'TECH',
  epoch,
  now: 0,
  floor: { amount: 40n * unit, source: 'grade' },
  gradeFeePips: 1000,
  frozen,
  currencies: [samplePool.currencies[0], USDG],
});
const open = row({ kind: 'open', end: 900, high: 100n * unit, bidder: BASKET });

describe('bidViewOf', () => {
  it('starts at the exact live minimum without grouping or losing token precision', () => {
    expect(initialBidAmount(open)).toBe('105');
    const precise = { ...row({ kind: 'idle' }), floor: { amount: 10_000_123_456n, source: 'grade' as const } };
    expect(initialBidAmount(precise)).toBe('10000.123456');
    expect(bidViewOf(precise, initialBidAmount(precise), 'live').cta.disabled).toBe(false);
  });

  it('does not confirm a bid beyond the connected account balance', () => {
    expect(bidViewOf(open, '105', 'live', 104n * unit).cta).toMatchObject({ disabled: true, reason: 'Not enough USDG' });
    expect(bidViewOf(open, '105', 'live', 105n * unit).cta.disabled).toBe(false);
  });

  it('rejects 104 and accepts 105 against a high bid of 100', () => {
    expect(bidViewOf(open, '104', 'live').cta).toMatchObject({ disabled: true, reason: 'Bid at least 105 USDG' });
    expect(bidViewOf(open, '105', 'live').cta).toMatchObject({ disabled: false, reason: null });
  });

  it('disables bidding with a reason while a term runs or the grade is frozen', () => {
    expect(bidViewOf(row({ kind: 'term', manager: BASKET, end: 9 }), '50', 'live').cta.reason).toContain('term is running');
    expect(bidViewOf(row({ kind: 'idle' }, true), '50', 'live').cta.reason).toContain('frozen');
  });

  it('needs a live seat capability', () => {
    expect(bidViewOf(row({ kind: 'idle' }), '50', 'connect').cta).toMatchObject({ disabled: true, reason: 'Connect a wallet on the fork to bid' });
    expect(bidViewOf(row({ kind: 'idle' }), '50', 'switch').cta.reason).toBe('Switch to the fork to bid');
  });
});

describe('breakEvenOf', () => {
  it('needs rent over the fee rate in daily volume and shows the profit above it', () => {
    expect(breakEvenOf(open, 20n * unit, 100)).toMatchObject({ breakEven: '20,000 USDG per day', pnl: { text: '+0 USDG per day', tone: 'up' } });
    expect(breakEvenOf(open, 45n * unit, 100).pnl.text).toBe('+0 USDG per day');
    expect(breakEvenOf(open, 20n * unit, 0).pnl).toMatchObject({ text: '-20 USDG per day', tone: 'down' });
    expect(breakEvenOf(open, 20n * unit, 200).pnl.text).toBe('+20 USDG per day');
  });
});
