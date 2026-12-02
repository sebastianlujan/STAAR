import { StoryContainer } from '@/interface/containers/StoryContainer';
import { HeroContainer } from '@/interface/containers/HeroContainer';
import { PlateOne, PlateThree, PlateTwo } from '@/interface/ui/organisms/LandingPlates';

export default function LandingPage() {
  return (
    <main>
      <HeroContainer />
      <PlateOne />
      <PlateTwo />
      <PlateThree>
        <StoryContainer />
      </PlateThree>
    </main>
  );
}
