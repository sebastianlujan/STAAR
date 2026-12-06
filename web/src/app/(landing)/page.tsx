import { FrontierContainer } from '@/interface/containers/basket/FrontierContainer';
import { HeroContainer } from '@/interface/containers/landing/HeroContainer';
import { ActorOrbits, LandingClosing, LandingQuestions, PortfolioExcerpt, RiskProblem } from '@/interface/ui/organisms/landing/LandingSections/LandingSections';

export default function LandingPage() {
  return (
    <main id="top">
      <HeroContainer />
      <RiskProblem />
      <FrontierContainer />
      <PortfolioExcerpt />
      <ActorOrbits />
      <LandingQuestions />
      <LandingClosing />
    </main>
  );
}
