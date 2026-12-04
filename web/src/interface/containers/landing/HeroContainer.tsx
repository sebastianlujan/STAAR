import { loadHeroCard } from '../../../infrastructure/demo/heroSnapshot';
import { Hero } from '../../ui/organisms/landing/Hero/Hero';
import { heroCardPropsOf } from './heroCardProps';
import { LiveBasketContainer } from './LiveBasketContainer';

export async function HeroContainer() {
  const data = await loadHeroCard();
  return (
    <>
      <Hero />
      <LiveBasketContainer card={data === null ? null : heroCardPropsOf(data)} vault={data?.address ?? ''} />
    </>
  );
}
