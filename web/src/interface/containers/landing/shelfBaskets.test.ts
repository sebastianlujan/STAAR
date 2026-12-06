import { describe, expect, it } from 'vitest';
import { DEMO_SHELF, shelfBasketsOf } from './shelfBaskets';

const vault = `0x${'ab'.repeat(20)}`;

describe('shelfBasketsOf', () => {
  it('keeps named baskets with a real vault address and adds their display name and thesis', () => {
    expect(shelfBasketsOf({ baskets: [{ symbol: 'BALLAST', name: 'STARR Ballast Basket', vault }] })).toEqual([
      { key: vault, name: 'Ballast', thesis: 'One share combines short-term Treasury and silver-linked tokens.', href: `/app/b/${vault}` },
    ]);
    expect(shelfBasketsOf({ baskets: [{ name: 'Unknown', vault }] })).toEqual([{ key: vault, name: 'Unknown', thesis: null, href: `/app/b/${vault}` }]);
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

describe('DEMO_SHELF', () => {
  it('lists the five demo baskets and sends them to the app', () => {
    expect(DEMO_SHELF.map((b) => b.name)).toEqual(['Technology', 'Megacaps', 'Semiconductors', 'Ballast', 'Frontiers']);
    expect(DEMO_SHELF.every((b) => b.href === '/app' && b.thesis !== null)).toBe(true);
  });
});
