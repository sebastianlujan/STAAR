'use client';

import { useEffect, useState } from 'react';
import type { Address, LegRef } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';

export function useBasketLegs(basket: Address): readonly LegRef[] | null {
  const services = useServices();
  const marketData = services.status === 'ready' ? services.services.ports.marketData : null;
  const [legs, setLegs] = useState<readonly LegRef[] | null>(null);
  useEffect(() => {
    if (marketData === null) return undefined;
    let current = true;
    marketData.listBaskets().then((baskets) => current && setLegs(baskets.find((b) => b.address.toLowerCase() === basket.toLowerCase())?.legs ?? null), () => current && setLegs(null));
    return () => {
      current = false;
    };
  }, [marketData, basket]);
  return legs;
}
