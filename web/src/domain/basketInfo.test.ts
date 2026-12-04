import { describe, expect, it } from 'vitest';
import { BASKET_INFO, basketInfoOf, findBasket } from './basketInfo';

describe('findBasket', () => {
  const baskets = [
    { symbol: 'TECH', address: '0xb01' },
    { symbol: 'MEGA', address: '0xb02' },
  ];

  it('matches a symbol or display name in any case, and nothing else', () => {
    expect(findBasket(baskets, 'tech')?.address).toBe('0xb01');
    expect(findBasket(baskets, 'Megacaps')?.address).toBe('0xb02');
    expect(findBasket(baskets, 'CHIPS')).toBeUndefined();
  });
});

describe('basketInfoOf', () => {
  it('finds a basket by symbol or display name, in any case', () => {
    expect(basketInfoOf('BALLAST')?.name).toBe('Ballast');
    expect(basketInfoOf('moonshot')?.name).toBe('Frontiers');
    expect(basketInfoOf('Megacaps')?.symbol).toBe('MEGA');
    expect(basketInfoOf('DEFN')).toBeNull();
  });

  it('gives every basket a name, a one-line thesis and an art path by symbol', () => {
    expect(BASKET_INFO.map((b) => b.symbol)).toEqual(['TECH', 'MEGA', 'CHIPS', 'BALLAST', 'MOONSHOT']);
    for (const { symbol, name, thesis, art } of BASKET_INFO) {
      expect(name.length).toBeGreaterThan(0);
      expect(thesis.endsWith('.')).toBe(true);
      expect(thesis.length).toBeLessThan(110);
      expect(art).toBe(`/art/baskets/${symbol === 'BALLAST' ? 'defn' : symbol === 'MOONSHOT' ? 'hbeta' : symbol.toLowerCase()}.webp`);
    }
  });
});
