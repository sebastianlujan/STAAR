'use client';

import { useMemo } from 'react';
import { watchBasketExplainer } from '../../../application/use-cases/explainerView';
import type { Address } from '../../../domain/types';
import { BasketExplainers } from '../../ui/organisms/basket/BasketExplainers/BasketExplainers';
import { useBasketLegs } from './useBasketLegs';
import { useWatched } from '../shared/useWatched';

export function BasketExplainersContainer({ address }: { address: Address }) {
  const explainer = useWatched((ports) => watchBasketExplainer(ports, address), `explainer:${address}`);
  const legs = useBasketLegs(address);
  const symbols = useMemo(() => Object.fromEntries((legs ?? []).map((l) => [l.token.address.toLowerCase(), l.token.symbol])), [legs]);
  return explainer.status === 'ready' ? <BasketExplainers view={explainer.value} symbols={symbols} /> : null;
}
