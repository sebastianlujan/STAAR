'use client';

import { useState } from 'react';
import type { Address } from '../../domain/types';
import { Skeleton } from '../ui/atoms/Skeleton';
import { StatusStrip } from '../ui/molecules/StatusStrip';
import { BasketHeader } from '../ui/organisms/BasketHeader';
import { FaqChips } from '../ui/organisms/FaqChips';
import type { TradeSide } from '../ui/organisms/TradeCard';
import { BasketExplainersContainer } from './BasketExplainersContainer';
import { BasketChartContainer } from './BasketChartContainer';
import { basketHeaderProps, type Scrub } from './basketHeaderProps';
import { MoneyFlowContainer } from './MoneyFlowContainer';
import { ShortPreviewContainer } from './ShortPreviewContainer';
import { TradePanelContainer } from './TradePanelContainer';
import { isFrozen } from './ticketView';
import { useNav, useRisk } from './useBasket';
import styles from './BasketContainer.module.css';

export function BasketContainer({ address, side }: { address: Address; side?: TradeSide }) {
  const nav = useNav(address);
  const risk = useRisk(address);
  const [scrub, setScrub] = useState<Scrub | null>(null);

  if (nav.status === 'error' || risk.status === 'error') return <p role="alert">This basket was not found or cannot be read right now.</p>;
  if (nav.status === 'loading' || risk.status === 'loading') return <Skeleton lines={4} label="Loading basket" />;
  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <BasketHeader {...basketHeaderProps(nav.value, risk.value, scrub)} />
        <StatusStrip swapsOpen={!isFrozen(risk.value.freeze)} gradeFresh={!risk.value.gradeStale} />
        <BasketChartContainer address={address} symbol={nav.value.symbol} onScrub={setScrub} />
        <MoneyFlowContainer address={address} symbol={nav.value.symbol} className={styles.section} />
        <BasketExplainersContainer address={address} />
        <ShortPreviewContainer address={address} symbol={nav.value.symbol} />
      </div>
      <div className={styles.side}>
        <TradePanelContainer address={address} symbol={nav.value.symbol} navWad={nav.value.navWad} risk={risk.value} side={side} />
        <FaqChips />
      </div>
    </div>
  );
}
