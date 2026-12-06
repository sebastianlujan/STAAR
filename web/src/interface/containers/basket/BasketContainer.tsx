'use client';

import Link from 'next/link';
import { useState } from 'react';
import { watchBasketExplainer } from '../../../application/use-cases/explainerView';
import { bandOf } from '../../../domain/grade';
import type { Address } from '../../../domain/types';
import { Icon } from '../../ui/atoms/Icon/Icon';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { Disclosure } from '../../ui/molecules/Disclosure/Disclosure';
import { BasketHeader } from '../../ui/organisms/basket/BasketHeader/BasketHeader';
import { FaqChips } from '../../ui/organisms/shared/FaqChips/FaqChips';
import { RiskGradeCard } from '../../ui/organisms/basket/RiskGradeCard/RiskGradeCard';
import type { TradeSide } from '../../ui/organisms/basket/TradeCard/TradeCard';
import { BasketChartContainer } from './BasketChartContainer';
import { basketHeaderProps, type Scrub } from './basketHeaderProps';
import { BasketExplainersContainer } from './BasketExplainersContainer';
import { MoneyFlowContainer } from './MoneyFlowContainer';
import { TradePanelContainer } from './TradePanelContainer';
import { isFrozen } from '../shared/ticketView';
import { useNav, useRisk } from './useBasket';
import { useWatched } from '../shared/useWatched';
import styles from './BasketContainer.module.css';

// band text per grade letter, read from the domain thresholds (sigma as a WAD)
const BANDS = { A: bandOf(0n)[1], B: bandOf(12n * 10n ** 16n)[1], C: bandOf(20n * 10n ** 16n)[1], D: bandOf(30n * 10n ** 16n)[1] };

export function BasketContainer({ address, side }: { address: Address; side?: TradeSide }) {
  const nav = useNav(address);
  const risk = useRisk(address);
  const explainer = useWatched((ports) => watchBasketExplainer(ports, address), `explainer:${address}`);
  const [scrub, setScrub] = useState<Scrub | null>(null);

  const letter = risk.status === 'ready' && risk.value.grade.kind === 'graded' ? risk.value.grade.letter : null;
  const band = letter ? BANDS[letter[0] as keyof typeof BANDS] : null;
  if (nav.status === 'error' || risk.status === 'error') return <p role="alert">This basket was not found or cannot be read right now.</p>;
  if (nav.status === 'loading' || risk.status === 'loading') return <Skeleton lines={4} label="Loading basket" />;
  return (
    <div className={styles.page}>
      <BasketHeader {...basketHeaderProps(nav.value, risk.value, scrub)} />
      {isFrozen(risk.value.freeze) ? (
        <div className={styles.freeze} role="status">
          <Icon name="pause" size={16} aria-hidden="true" />
          <div>
            <b>Swaps paused — price data needs an update</b>
            <p>Buying, selling and new bids are unavailable. Redeeming shares and withdrawing liquidity remain available.</p>
          </div>
        </div>
      ) : null}
      <div className={styles.layout}>
        <div className={styles.main}>
          <div className={styles.chartMain}>
          <BasketChartContainer address={address} symbol={nav.value.symbol} onScrub={setScrub} />
          <details className={styles.chartDetails}>
            <summary>Data details</summary>
            <p>Value per share is the reference value of underlying assets per share, in USD. It is not an executable trade price; the pool price can differ.</p>
            <p>The current value is read from the configured data source. The history contains available oracle observations; it is not a promise of execution at that price.</p>
          </details>
          <dl className={styles.facts}>
            <div>
              <dt>Fee for a $1,000 buy</dt>
              <dd>
                ${((1000 * Number(risk.value.feePips)) / 1e6).toFixed(2)} <small>USDG</small>
              </dd>
            </div>
            <div>
              <dt>Underlying assets</dt>
              <dd>
                {explainer.status === 'ready' ? explainer.value.legs.length : '—'} <small>fixed-unit legs</small>
              </dd>
            </div>
            <div>
              <dt>Risk band</dt>
              <dd>
                {band ?? 'Not graded'} {band ? <small>volatility</small> : null}
              </dd>
            </div>
          </dl>
          </div>
          <div className={styles.belowChart}>
          <BasketExplainersContainer address={address} basket={nav.value.symbol} legs={explainer.status === 'ready' ? explainer.value.legs : null} />
          <div className={styles.gradeDetails}>
            <Disclosure title={letter ? `What does grade ${letter} mean?` : 'How the risk grade works'} className={styles.howItWorks}>
            {explainer.status === 'ready' ? <RiskGradeCard grade={risk.value.grade} reason={explainer.value.reason} samples={explainer.value.samples} /> : null}
            <MoneyFlowContainer address={address} symbol={nav.value.symbol} />
            <FaqChips />
            </Disclosure>
          </div>
          </div>
        </div>
        <div className={styles.side}>
          <TradePanelContainer address={address} symbol={nav.value.symbol} navWad={nav.value.navWad} risk={risk.value} side={side} />

        </div>
      </div>
    </div>
  );
}
