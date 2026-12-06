export type MarketCategory = 'All' | 'Technology' | 'Diversifiers';
export type BasketInfo = { symbol: string; name: string; thesis: string; art?: string; category?: 'Technology' | 'Diversifiers'; aliases?: readonly string[] };

// Curated market order and identity follow the approved product reference.
export const BASKET_INFO: readonly BasketInfo[] = [
  {"symbol": "TECH", "name": "Technology", "thesis": "One share holds QQQ, NVIDIA and Tesla tokens in fixed quantities.", "art": "/art/baskets/tech.webp", "category": "Technology", "aliases": ["Tech"]},
  {"symbol": "MEGA", "name": "Megacaps", "thesis": "One share holds tokens linked to five large technology companies.", "art": "/art/baskets/mega.webp", "category": "Technology", "aliases": []},
  {"symbol": "CHIPS", "name": "Semiconductors", "thesis": "One share holds five semiconductor-company tokens.", "art": "/art/baskets/chips.webp", "category": "Technology", "aliases": ["Chips"]},
  {"symbol": "BALLAST", "name": "Ballast", "thesis": "One share combines short-term Treasury and silver-linked tokens.", "art": "/art/baskets/defn.webp", "category": "Diversifiers", "aliases": []},
  {"symbol": "MOONSHOT", "name": "Frontiers", "thesis": "One share holds quantum, space and digital-asset company tokens.", "art": "/art/baskets/hbeta.webp", "category": "Technology", "aliases": ["Moonshots"]},
];

export const marketOrder = (symbol: string): number => {
  const index = BASKET_INFO.findIndex((basket) => basket.symbol === symbol.toUpperCase());
  return index < 0 ? BASKET_INFO.length : index;
};

// a config names a basket by its display name, the chain by its symbol, so either finds it
export const basketInfoOf = (key: string): BasketInfo | null =>
  BASKET_INFO.find((b) => b.symbol === key.toUpperCase() || b.name.toLowerCase() === key.toLowerCase() || b.aliases?.some((alias) => alias.toLowerCase() === key.toLowerCase())) ?? null;

// a /app/b/<symbol> route: the chain's symbol wins, and a display name maps to its symbol
export const findBasket = <B extends { symbol: string }>(baskets: readonly B[], key: string): B | undefined => {
  const symbol = basketInfoOf(key)?.symbol ?? key.toUpperCase();
  return baskets.find((basket) => basket.symbol.toUpperCase() === symbol);
};

const REFERENCE_ASSETS: Readonly<Record<string, readonly string[]>> = {
  TECH: ['QQQ', 'NVDA', 'TSLA'],
  MEGA: ['AAPL', 'MSFT', 'AMZN', 'GOOGL', 'META'],
  CHIPS: ['NVDA', 'AMD', 'TSM', 'ASML', 'MU'],
  BALLAST: ['SGOV', 'SLV'],
  MOONSHOT: ['IONQ', 'RGTI', 'RKLB', 'MSTR', 'COIN'],
};
export function orderAssets<T>(basket: string, assets: readonly T[], symbolOf: (asset: T) => string): T[] {
  const order = REFERENCE_ASSETS[basket] ?? [];
  const rank = (asset: T) => { const index = order.indexOf(symbolOf(asset)); return index < 0 ? order.length : index; };
  return assets.toSorted((a, b) => rank(a) - rank(b));
}
