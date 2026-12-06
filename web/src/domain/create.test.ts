import { describe, expect, it } from 'vitest';
import { draftIssues, navPreview, navSqrtPriceX96, type ListedAsset } from './create';
import type { Address } from './types';
import { WAD } from './wad';

const [QQQ, NVDA, SPY] = ['0x0000000000000000000000000000000000000a01', '0x0000000000000000000000000000000000000a02', '0x0000000000000000000000000000000000000a03'] as Address[] as [Address, Address, Address];
const listed: ListedAsset[] = [
  { token: { address: QQQ, symbol: 'QQQ', decimals: 18 }, priceWad: 500n * WAD },
  { token: { address: NVDA, symbol: 'NVDA', decimals: 18 }, priceWad: 150n * WAD },
  { token: { address: SPY, symbol: 'SPY', decimals: 18 }, priceWad: null },
];
const draft = { name: 'My basket', symbol: 'MINE', legs: [{ token: QQQ, units: WAD }, { token: NVDA, units: 2n * WAD }] };

describe('draftIssues', () => {
  it('passes a listed, unique, non-zero draft', () => {
    expect(draftIssues(draft, listed)).toEqual([]);
  });

  it('mirrors the vault and factory rules', () => {
    expect(draftIssues({ ...draft, legs: [] }, listed)).toEqual(['no-legs']);
    expect(draftIssues({ ...draft, legs: [{ token: QQQ, units: 0n }] }, listed)).toEqual(['zero-units']);
    expect(draftIssues({ ...draft, legs: [{ token: QQQ, units: WAD }, { token: QQQ.toUpperCase() as Address, units: WAD }] }, listed)).toEqual(['duplicate-leg']);
    expect(draftIssues({ ...draft, legs: [{ token: '0x0000000000000000000000000000000000000bad', units: WAD }] }, listed)).toEqual(['unlisted-leg']);
    expect(draftIssues({ ...draft, name: ' ', symbol: '' }, listed)).toEqual(['no-name', 'no-symbol']);
    expect(draftIssues({ ...draft, symbol: 'é'.repeat(17) }, listed)).toEqual(['too-long']);
    expect(draftIssues({ ...draft, name: 'x'.repeat(32) }, listed)).toEqual([]);
  });
});

describe('navPreview', () => {
  it('sums units times the listed prices', () => {
    expect(navPreview(draft.legs, listed)).toBe(800n * WAD);
    expect(navPreview([{ token: QQQ, units: WAD / 2n }], listed)).toBe(250n * WAD);
  });

  it('waits for every price and at least one leg', () => {
    expect(navPreview([...draft.legs, { token: SPY, units: WAD }], listed)).toBeNull();
    expect(navPreview([], listed)).toBeNull();
  });
});

describe('navSqrtPriceX96', () => {
  it('matches NavLib.sqrtPriceX96(nav, 18, 18, 6), computed with an integer sqrt in Python', () => {
    expect(navSqrtPriceX96(900n * WAD, 6)).toBe(2376844875427930127806318n);
    expect(navSqrtPriceX96(123456789012345678901n, 6)).toBe(880312912863751171571570n);
    expect(navSqrtPriceX96(0n, 6)).toBe(0n);
  });
});
