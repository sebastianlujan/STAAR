import { HeroContainer } from '@/interface/containers/HeroContainer';
import { PlateOne, PlateTwo } from '@/interface/ui/organisms/LandingPlates';

export default function LandingPage() {
  return (
    <main>
      <HeroContainer />
      <PlateOne />
      <PlateTwo />
    </main>
  );
}
