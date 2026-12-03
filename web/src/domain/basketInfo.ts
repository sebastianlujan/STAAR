export type BasketInfo = { symbol: string; name: string; thesis: string; art?: string };

// art files land in a later change; until then a page renders nothing for them
const info = (symbol: string, name: string, thesis: string): BasketInfo => ({ symbol, name, thesis, art: `/art/baskets/${symbol.toLowerCase()}.webp` });

// the one place for display names and thesis lines; they describe what a basket holds, never how it will perform
export const BASKET_INFO: readonly BasketInfo[] = [
  info('BALLAST', 'Ballast', 'Short-term Treasuries and silver: the calm end of the shelf.'),
  info('MEGA', 'Megacaps', 'Five of the largest US companies by market value, in one token.'),
  info('TECH', 'Tech', 'The Nasdaq-100 fund with NVIDIA and Tesla on top.'),
  info('CHIPS', 'Chips', 'Chip designers, a foundry, a lithography toolmaker and a memory maker.'),
  info('MOONSHOT', 'Moonshots', 'Quantum computing, small rockets and bitcoin-heavy balance sheets: the volatile end of the shelf.'),
];

// a config names a basket by its display name, the chain by its symbol, so either finds it
export const basketInfoOf = (key: string): BasketInfo | null =>
  BASKET_INFO.find((b) => b.symbol === key.toUpperCase() || b.name.toLowerCase() === key.toLowerCase()) ?? null;

// a /app/b/<symbol> route: the chain's symbol wins, and a display name maps to its symbol
export const findBasket = <B extends { symbol: string }>(baskets: readonly B[], key: string): B | undefined => {
  const symbol = basketInfoOf(key)?.symbol ?? key.toUpperCase();
  return baskets.find((basket) => basket.symbol.toUpperCase() === symbol);
};
