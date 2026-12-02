import { BasketShelfContainer } from '@/interface/containers/BasketShelfContainer';
import { StoryContainer } from '@/interface/containers/StoryContainer';
import { HeroContainer } from '@/interface/containers/HeroContainer';
import { OrbitalDivider } from '@/interface/ui/atoms/OrbitalDivider';
import { Faq } from '@/interface/ui/organisms/Faq';
import { FinalCta } from '@/interface/ui/organisms/FinalCta';
import { HookLifecycle } from '@/interface/ui/organisms/HookLifecycle';
import { ProtocolActions } from '@/interface/ui/organisms/ProtocolActions';
import { PlateOne, PlateSeven, PlateThree, PlateTwo } from '@/interface/ui/organisms/LandingPlates';

export default function LandingPage() {
  return (
    <main>
      <HeroContainer />
      <PlateOne />
      <OrbitalDivider />
      <PlateTwo />
      <OrbitalDivider />
      <PlateThree>
        <StoryContainer />
      </PlateThree>
      <OrbitalDivider />
      <HookLifecycle />
      <OrbitalDivider />
      <ProtocolActions />
      <OrbitalDivider />
      <BasketShelfContainer />
      <OrbitalDivider />
      <PlateSeven />
      <OrbitalDivider />
      <Faq />
      <FinalCta />
    </main>
  );
}
