import { PortfolioContainer } from '@/interface/containers/PortfolioContainer';

export default function PortfolioPage() {
  return (
    <>
      <h1>Portfolio</h1>
      <p>One account view across every role: basket holdings, liquidity positions and earnings to claim, kept apart. Balances and values are read from the chain, or fixed sample amounts in the demo.</p>
      <PortfolioContainer />
    </>
  );
}
