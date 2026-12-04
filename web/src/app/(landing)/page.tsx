import { FrontierContainer } from '@/interface/containers/FrontierContainer';
import { HeroContainer } from '@/interface/containers/HeroContainer';
import { ActorOrbits, LandingClosing, LandingQuestions, PortfolioExcerpt, RiskProblem } from '@/interface/ui/organisms/LandingSections';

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
