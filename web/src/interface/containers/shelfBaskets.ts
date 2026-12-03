import { BASKET_INFO, basketInfoOf } from '../../domain/basketInfo';

export type ShelfBasket = { key: string; name: string; thesis: string | null; href: string };

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const ZERO = /^0x0{40}$/;

export function shelfBasketsOf(raw: unknown): ShelfBasket[] {
  const baskets = (raw as { baskets?: unknown } | null)?.baskets;
  if (!Array.isArray(baskets)) return [];
  return baskets.flatMap((entry: { name?: unknown; vault?: unknown } | null) => {
    if (typeof entry?.name !== 'string' || typeof entry.vault !== 'string' || !ADDRESS.test(entry.vault) || ZERO.test(entry.vault)) return [];
    const info = basketInfoOf(entry.name);
    return [{ key: entry.vault, name: info?.name ?? entry.name, thesis: info?.thesis ?? null, href: `/app/b/${entry.vault}` }];
  });
}

// with no fork config the app runs its demo engine, which serves these same baskets
export const DEMO_SHELF: readonly ShelfBasket[] = BASKET_INFO.map(({ symbol, name, thesis }) => ({ key: symbol, name, thesis, href: '/app' }));
