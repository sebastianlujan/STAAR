import { describe, expect, it } from 'vitest';
import { samplePool } from '../../../application/testing/fakes';
import { addOrderOf, addPreviewOf, positionIdOf, rangeNoteOf } from './liquidityView';

describe('liquidityView', () => {
  it('keeps full range at the usable tick bounds instead of falling back to a narrow range', () => {
    const { bounds } = addOrderOf(samplePool, { range: 'full', amounts: ['1', '1'], positionId: '' });
    const limit = Math.floor(887272 / samplePool.tickSpacing) * samplePool.tickSpacing;
    expect(bounds).toEqual({ tickLower: -limit, tickUpper: limit });
  });
  it('builds an add order on tick spacing from the draft', () => {
    const { bounds, amount1Max, valid } = addOrderOf(samplePool, { range: 'narrow', amounts: ['', '5'], positionId: '' });
    expect(bounds.tickLower % samplePool.tickSpacing === 0).toBe(true);
    expect([amount1Max, valid]).toEqual([5n * 10n ** BigInt(samplePool.currencies[1].decimals), false]);
  });

  it('flags an empty amount or malformed input as invalid', () => {
    expect(addOrderOf(samplePool, { range: 'wide', amounts: ['1', '1'], positionId: '' }).valid).toBe(true);
    expect(addOrderOf(samplePool, { range: 'wide', amounts: ['x', '1'], positionId: '' }).valid).toBe(false);
  });

  it('says whether rent reaches the chosen range', () => {
    expect(rangeNoteOf(0, { tickLower: -60, tickUpper: 60 }).inRange).toBe(true);
    expect(rangeNoteOf(500, { tickLower: -60, tickUpper: 60 }).text).toContain('Out of range');
  });

  it('parses a position id', () => {
    expect([positionIdOf(' 42 '), positionIdOf('4x')]).toEqual([42n, null]);
  });
});

describe('addPreviewOf', () => {
  const leg = (amount: bigint | null, balance: bigint | null) => ({ symbol: 'USDG', decimals: 6, balance, amount });
  it('shows the balance left after the deposit and the income source', () => {
    const { lines, error } = addPreviewOf('TECH', false, [leg(null, null), leg(500_000000n, 10_000_000000n)]);
    expect(error).toBeNull();
    expect(lines.map(({ label }) => label)).toEqual(['Pool', 'USDG after', 'LP income source now']);
    expect(lines[2]?.value).toBe('Swap fees · no active seat');
  });
  it('flags an amount above the balance', () => {
    expect(addPreviewOf('TECH', true, [leg(2n, 1n), leg(null, null)]).error).toMatch(/exceeds/);
  });
});
