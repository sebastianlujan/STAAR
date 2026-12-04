'use client';

import { useState } from 'react';
import type { Address } from '../../../domain/types';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { BasketHeader } from '../../ui/organisms/basket/BasketHeader/BasketHeader';
import { BasketExplainersContainer } from './BasketExplainersContainer';
import { BasketChartContainer } from './BasketChartContainer';
import { basketHeaderProps, type Scrub } from './basketHeaderProps';
import { ShortPreviewContainer } from './ShortPreviewContainer';
import { TradePanelContainer } from './TradePanelContainer';
import { useNav, useRisk } from './useBasket';
import { AllocationContainer } from './AllocationContainer';
import styles from './BasketContainer.module.css';

export function BasketContainer({ address }: { address: Address }) {
  const nav = useNav(address);
  const risk = useRisk(address);
  const [scrub, setScrub] = useState<Scrub | null>(null);

  if (nav.status === 'error' || risk.status === 'error') return <p role="alert">This basket was not found or cannot be read right now.</p>;
  if (nav.status === 'loading' || risk.status === 'loading') return <Skeleton lines={4} label="Loading basket" />;
  return (
    <>
      <BasketHeader {...basketHeaderProps(nav.value, risk.value, scrub)} />
      <div className={styles.layout}>
        <BasketChartContainer address={address} symbol={nav.value.symbol} onScrub={setScrub} />
        <TradePanelContainer address={address} symbol={nav.value.symbol} risk={risk.value} />
      </div>
      <BasketExplainersContainer address={address} />
      <AllocationContainer address={address} />
      <ShortPreviewContainer address={address} symbol={nav.value.symbol} />
    </>
  );
}
