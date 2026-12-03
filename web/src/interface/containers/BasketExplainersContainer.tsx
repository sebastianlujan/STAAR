'use client';

import { useMemo } from 'react';
import type { ExplainerView } from '../../domain/explain';
import type { Address } from '../../domain/types';
import { BasketExplainers } from '../ui/organisms/BasketExplainers';
import { useBasketLegs } from './useBasketLegs';

export function BasketExplainersContainer({ address, legs }: { address: Address; legs: ExplainerView['legs'] }) {
  const refs = useBasketLegs(address);
  const symbols = useMemo(() => Object.fromEntries((refs ?? []).map((l) => [l.token.address.toLowerCase(), l.token.symbol])), [refs]);
  return <BasketExplainers legs={legs} symbols={symbols} />;
}
