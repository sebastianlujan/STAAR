'use client';

import Link from 'next/link';
import { useState } from 'react';
import { watchBasketExplainer } from '../../application/use-cases/explainerView';
import { feeText } from '../../domain/fee';
import { bandOf } from '../../domain/grade';
import type { Address } from '../../domain/types';
import { Icon } from '../ui/atoms/Icon';
import { Skeleton } from '../ui/atoms/Skeleton';
import { Disclosure } from '../ui/molecules/Disclosure';
import { BasketHeader } from '../ui/organisms/BasketHeader';
import type { TradeSide } from '../ui/organisms/TradeCard';
import { AllocationContainer } from './AllocationContainer';
import { BasketChartContainer } from './BasketChartContainer';
import { basketHeaderProps, type Scrub } from './basketHeaderProps';
import { BasketExplainersContainer } from './BasketExplainersContainer';
import { TradePanelContainer } from './TradePanelContainer';
import { isFrozen } from './ticketView';
import { useNav, useRisk } from './useBasket';
import { useWatched } from './useWatched';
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
          <BasketChartContainer address={address} symbol={nav.value.symbol} onScrub={setScrub} />
          <details className={styles.chartDetails}>
            <summary>Data details</summary>
            <p>Value per share is the reference value of underlying assets per share, in USD. It is not an executable trade price; the pool price can differ.</p>
            <p>Reference captured 4 Dec 2026 from a local fork interface. Underlying source as-of unknown.</p>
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
          {explainer.status === 'ready' ? <BasketExplainersContainer address={address} legs={explainer.value.legs} /> : null}
          <div className={styles.gradeDetails}>
            <Disclosure title={letter ? `What does grade ${letter} mean?` : 'How the risk grade works'} className={styles.howItWorks}>
              {letter ? (
                <p>
                  The grade summarizes modeled basket volatility. Grade {letter} maps to a {feeText(risk.value.feePips)} swap fee. It does not predict returns or guarantee protection against loss.
                </p>
              ) : (
                <p>The grade summarizes modeled basket volatility and sets the swap fee. It does not predict returns or guarantee protection against loss.</p>
              )}
              <p>A worsening grade applies immediately. An improvement waits through the protocol&rsquo;s delay. The grade can also freeze trading when its inputs are stale.</p>
              <Link href="/app/protocol" className={styles.policy}>
                View risk and fee policy <span aria-hidden="true">→</span>
              </Link>
            </Disclosure>
          </div>
          <AllocationContainer address={address} />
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
