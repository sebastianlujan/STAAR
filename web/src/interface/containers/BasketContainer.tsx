'use client';

import Link from 'next/link';
import { useState } from 'react';
import { watchBasketExplainer } from '../../application/use-cases/explainerView';
import type { Address } from '../../domain/types';
import { Skeleton } from '../ui/atoms/Skeleton';
import { Disclosure } from '../ui/molecules/Disclosure';
import { StatusStrip } from '../ui/molecules/StatusStrip';
import { BasketHeader } from '../ui/organisms/BasketHeader';
import { FaqChips } from '../ui/organisms/FaqChips';
import { RiskGradeCard } from '../ui/organisms/RiskGradeCard';
import type { TradeSide } from '../ui/organisms/TradeCard';
import { BasketChartContainer } from './BasketChartContainer';
import { basketHeaderProps, type Scrub } from './basketHeaderProps';
import { BasketExplainersContainer } from './BasketExplainersContainer';
import { MoneyFlowContainer } from './MoneyFlowContainer';
import { ShortPreviewContainer } from './ShortPreviewContainer';
import { TradePanelContainer } from './TradePanelContainer';
import { isFrozen } from './ticketView';
import { useNav, useRisk } from './useBasket';
import { useWatched } from './useWatched';
import styles from './BasketContainer.module.css';

export function BasketContainer({ address, side }: { address: Address; side?: TradeSide }) {
  const nav = useNav(address);
  const risk = useRisk(address);
  const explainer = useWatched((ports) => watchBasketExplainer(ports, address), `explainer:${address}`);
  const [scrub, setScrub] = useState<Scrub | null>(null);

  if (nav.status === 'error' || risk.status === 'error') return <p role="alert">This basket was not found or cannot be read right now.</p>;
  if (nav.status === 'loading' || risk.status === 'loading') return <Skeleton lines={4} label="Loading basket" />;
  return (
    <div className={styles.page}>
      <BasketHeader {...basketHeaderProps(nav.value, risk.value, scrub)} />
      <div className={styles.layout}>
        <div className={styles.main}>
          <StatusStrip swapsOpen={!isFrozen(risk.value.freeze)} gradeFresh={!risk.value.gradeStale} />
          <BasketChartContainer address={address} symbol={nav.value.symbol} onScrub={setScrub} />
          <section className={styles.section} aria-labelledby="data-details">
            <h2 id="data-details" className={styles.heading}>
              Data details
            </h2>
            <dl className={styles.details}>
              <div>
                <dt>Reference value</dt>
                <dd>Value / share is the basket value: what the stocks behind one share are worth, in USD. It is a reference, not a quote; the pool price can differ.</dd>
              </div>
              <div>
                <dt>Captured</dt>
                <dd>4 Dec 2026</dd>
              </div>
              <div>
                <dt>Underlying source as of</dt>
                <dd>Unknown</dd>
              </div>
            </dl>
          </section>
          {explainer.status === 'ready' ? <BasketExplainersContainer address={address} legs={explainer.value.legs} /> : null}
          <div className={styles.section}>
            <Disclosure title="How it works" className={styles.howItWorks}>
              {explainer.status === 'ready' ? <RiskGradeCard grade={risk.value.grade} reason={explainer.value.reason} samples={explainer.value.samples} /> : null}
              <MoneyFlowContainer address={address} symbol={nav.value.symbol} />
              <FaqChips />
            </Disclosure>
          </div>
          <ShortPreviewContainer address={address} symbol={nav.value.symbol} />
        </div>
        <div className={styles.side}>
          <TradePanelContainer address={address} symbol={nav.value.symbol} navWad={nav.value.navWad} risk={risk.value} side={side} />
          <nav className={styles.more} aria-label={`More for ${nav.value.symbol}`}>
            <Link href={`/app/earn?basket=${address}`}>Earn on this pool</Link>
            <Link href={`/app/curate?basket=${address}`}>Curate this basket</Link>
          </nav>
        </div>
      </div>
    </div>
  );
}
