import { ProtocolContainer } from '@/interface/containers/ProtocolContainer';
import { PageHead, SectionTitle, TextLink, ws } from '@/interface/ui/organisms/Workspace';

const LINES = [
  ['Risk grades', 'Grades describe modeled volatility, not credit quality or expected return. The implemented model can reach eight notches: A, A−, B, B−, C, C−, D and D−.'],
  ['Grade changes', 'Worse grades apply immediately. Better grades wait through the configured delay.'],
  ['When inputs become stale', 'Swaps and new bids pause. Liquidity withdrawals remain available. Basket redemption is a separate operation; an unsendable asset may become claimable later.'],
  ['Fee rights and liquidity', 'No active seat: LPs receive swap fees. Active seat: the seat holder receives swap fees and LPs receive its accrued rent while in range.'],
  ['Network and readiness', 'Robinhood Chain is the deployment target. This app reads a local fork of it; it is not a security assessment.'],
] as const;

export default function ProtocolPage() {
  return (
    <>
      <PageHead title="Protocol" lede="How basket risk becomes a trading fee." />
      <div className={ws.flowSteps}>
        <div>
          <strong>Observe prices</strong>Verified Chainlink rounds
        </div>
        <div>
          <strong>Calculate a grade</strong>Basket volatility
        </div>
        <div>
          <strong>Apply the fee</strong>Uniswap v4 pool
        </div>
      </div>
      <dl className={ws.lines}>
        {LINES.map(([term, text]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <SectionTitle title="Live state" lede="Oracle health, the fee ladder and the contracts, read from the fork. Anyone can call the keeper functions." />
      <ProtocolContainer />
      <TextLink href="/app">Return to markets</TextLink>
    </>
  );
}
