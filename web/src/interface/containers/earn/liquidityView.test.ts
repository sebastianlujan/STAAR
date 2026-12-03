import { describe, expect, it } from 'vitest';
import { samplePool } from '../../../application/testing/fakes';
import { addOrderOf, positionIdOf, rangeNoteOf } from './liquidityView';

describe('liquidityView', () => {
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
