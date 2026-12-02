'use client';

import type { Address } from '../../domain/types';
import { Skeleton } from '../ui/atoms/Skeleton';
import { BasketHeader } from '../ui/organisms/BasketHeader';
import { basketHeaderProps } from './basketHeaderProps';
import { useNav, useRisk } from './useBasket';

export function BasketContainer({ address }: { address: Address }) {
  const nav = useNav(address);
  const risk = useRisk(address);

  if (nav.status === 'error' || risk.status === 'error') return <p role="alert">This basket was not found or cannot be read right now.</p>;
  if (nav.status === 'loading' || risk.status === 'loading') return <Skeleton lines={4} label="Loading basket" />;
  return <BasketHeader {...basketHeaderProps(nav.value, risk.value)} />;
}
