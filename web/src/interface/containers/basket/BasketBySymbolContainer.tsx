'use client';

import { poll } from '../../../application/use-cases/poll';
import { findBasket } from '../../../domain/basketInfo';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import type { TradeSide } from '../../ui/organisms/basket/TradeCard/TradeCard';
import { BasketContainer } from './BasketContainer';
import { useWatched } from '../shared/useWatched';

// the symbol-to-vault map depends on the data source, which is only known in the browser
export function BasketBySymbolContainer({ symbol, side }: { symbol: string; side?: TradeSide }) {
  const baskets = useWatched((ports) => poll(() => ports.marketData.listBaskets(), 60_000), 'baskets');
  if (baskets.status === 'loading') return <Skeleton lines={4} label="Loading basket" />;
  const found = baskets.status === 'ready' ? findBasket(baskets.value, symbol) : undefined;
  if (found === undefined) return <p role="alert">This basket was not found or cannot be read right now.</p>;
  return <BasketContainer address={found.address} side={side} />;
}
