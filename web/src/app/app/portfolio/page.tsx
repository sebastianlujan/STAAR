import { PortfolioContainer } from '@/interface/containers/PortfolioContainer';

export default function PortfolioPage() {
  return (
    <>
      <h1>Portfolio</h1>
      <p>Everything this wallet holds in STARR and can collect. Balances and values are read from the chain, or fixed sample amounts in the demo.</p>
      <PortfolioContainer />
    </>
  );
}
