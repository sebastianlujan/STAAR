import type { Address } from '../../domain/types';

export type ShelfBasket = { name: string; symbol: string | null; vault: Address };

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const ZERO = /^0x0{40}$/;

export function shelfBasketsOf(raw: unknown): ShelfBasket[] {
  const baskets = (raw as { baskets?: unknown } | null)?.baskets;
  if (!Array.isArray(baskets)) return [];
  return baskets.flatMap((entry: { name?: unknown; symbol?: unknown; vault?: unknown } | null) =>
    typeof entry?.name === 'string' && typeof entry.vault === 'string' && ADDRESS.test(entry.vault) && !ZERO.test(entry.vault)
      ? [{ name: entry.name, symbol: typeof entry.symbol === 'string' ? entry.symbol : null, vault: entry.vault as Address }]
      : [],
  );
}
