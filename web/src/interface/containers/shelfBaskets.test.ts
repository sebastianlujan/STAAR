import { describe, expect, it } from 'vitest';
import { shelfBasketsOf } from './shelfBaskets';

const vault = `0x${'ab'.repeat(20)}`;

describe('shelfBasketsOf', () => {
  it('keeps named baskets with a real vault address', () => {
    expect(shelfBasketsOf({ baskets: [{ name: 'STARR Tech Basket', symbol: 'TECH', vault }] })).toEqual([{ name: 'STARR Tech Basket', symbol: 'TECH', vault }]);
    expect(shelfBasketsOf({ baskets: [{ name: 'TECH', vault }] })).toEqual([{ name: 'TECH', symbol: null, vault }]);
  });

  it('drops placeholders and malformed entries', () => {
    const zero = `0x${'0'.repeat(40)}`;
    expect(shelfBasketsOf({ baskets: [{ name: 'X', vault: zero }, { name: 'Y', vault: 'nope' }, null, { vault }] })).toEqual([]);
  });

  it('returns nothing for a config error body', () => {
    expect(shelfBasketsOf({ error: 'config not published' })).toEqual([]);
    expect(shelfBasketsOf(null)).toEqual([]);
  });
});
