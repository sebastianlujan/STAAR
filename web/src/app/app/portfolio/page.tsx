import { PortfolioContainer } from '@/interface/containers/PortfolioContainer';
import { PageHead } from '@/interface/ui/organisms/Workspace';

export default function PortfolioPage() {
  return (
    <>
      <PageHead title="Portfolio" lede="Your capital, positions and earnings in one place." />
      <PortfolioContainer />
    </>
  );
}
