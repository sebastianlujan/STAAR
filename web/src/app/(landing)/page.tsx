import { BasketShelfContainer } from '@/interface/containers/landing/BasketShelfContainer';
import { StoryContainer } from '@/interface/containers/landing/StoryContainer';
import { HeroContainer } from '@/interface/containers/landing/HeroContainer';
import { OrbitalDivider } from '@/interface/ui/atoms/OrbitalDivider/OrbitalDivider';
import { Faq } from '@/interface/ui/organisms/landing/Faq/Faq';
import { FinalCta } from '@/interface/ui/organisms/landing/FinalCta/FinalCta';
import { HookLifecycle } from '@/interface/ui/organisms/landing/HookLifecycle/HookLifecycle';
import { ProtocolActions } from '@/interface/ui/organisms/landing/ProtocolActions/ProtocolActions';
import { PlateOne, PlateSeven, PlateThree, PlateTwo } from '@/interface/ui/organisms/landing/LandingPlates/LandingPlates';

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
