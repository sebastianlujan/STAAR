import { Fragment } from 'react';
import { ProtocolContainer } from '@/interface/containers/protocol/ProtocolContainer';
import { PageHead, SectionTitle, TextLink, ws } from '@/interface/ui/organisms/shared/Workspace/Workspace';
import styles from '@/interface/containers/protocol/ProtocolContainer.module.css';

const LINES = [
  ['Risk grades', 'Grades describe modeled volatility, not credit quality or expected return. The implemented model can reach eight notches: A, A−, B, B−, C, C−, D and D−.'],
  ['Grade changes', 'Worse grades apply immediately. Better grades wait through the configured delay. The current reference uses five days.'],
  ['When inputs become stale', 'Swaps and new bids pause. Liquidity withdrawals remain available. Basket redemption is a separate operation; an unsendable asset may become claimable later.'],
  ['Fee rights and liquidity', 'No active seat: LPs receive swap fees. Active seat: the seat holder receives swap fees and LPs receive its accrued rent while in range.'],
  ['Network and readiness', 'Robinhood Chain is the deployment target. This app reads a local fork of it; it is not a security assessment.'],
] as const;

const STEPS = [
  ['Observe prices', 'Verified Chainlink rounds'],
  ['Calculate a grade', 'Basket volatility'],
  ['Apply the fee', 'Uniswap v4 pool'],
] as const;

const line = ([term, text]: readonly [string, string]) => (
  <div key={term}>
    <dt>{term}</dt>
    <dd>{text}</dd>
  </div>
);

export default async function ProtocolPage({ searchParams }: { searchParams: Promise<{ diagnostics?: string }> }) {
  const diagnostics = (await searchParams).diagnostics === '1';
  return (
    <>
      <PageHead title="Protocol" lede="How basket risk becomes a trading fee." />
      <div className={styles.diagram}>
        {STEPS.map(([title, note], i) => (
          <Fragment key={title}>
            {i > 0 ? <span className={styles.arrow}>→</span> : null}
            <div>
              <strong>{title}</strong>
              <small>{note}</small>
            </div>
          </Fragment>
        ))}
      </div>
      <dl className={ws.lines}>
        {LINES.slice(0, 1).map(line)}
        <div>
          <dt>Fee examples</dt>
          <dd>
            <span className={styles.ice}>C → 0.031%</span>
            <span className={styles.copper}>D → 0.1004%</span>
            <br />
            <span className={styles.note}>Reference schedule. Fees vary with the applied grade.</span>
          </dd>
        </div>
        {LINES.slice(1).map(line)}
      </dl>
      {diagnostics ? <details className={styles.diagnostics} open><summary>Live protocol details</summary>
      <SectionTitle title="Live state" lede="Oracle health, the fee ladder and the contracts, read from the fork. Anyone can call the keeper functions." />
      <ProtocolContainer />
      </details> : null}
      <TextLink href="/app">Return to markets</TextLink>
    </>
  );
}
