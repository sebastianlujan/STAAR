import type { HeroCardData } from '../../application/use-cases/heroCard';
import { changeText, navText } from '../../domain/display';
import { feeText } from '../../domain/fee';
import { loadHeroCard } from '../../infrastructure/demo/heroSnapshot';
import { Hero } from '../ui/organisms/Hero';
import type { HeroCardProps } from '../ui/organisms/HeroCard';
import { LiveBasket } from '../ui/organisms/LiveBasket';

export const heroCardPropsOf = (data: HeroCardData): HeroCardProps => ({
  symbol: data.symbol,
  legs: data.legs,
  grade: data.grade,
  fee: feeText(data.feePips),
  nav: navText(data.navWad),
  change: changeText(data.change ?? 0n),
  index: data.index,
});

export async function HeroContainer() {
  const data = await loadHeroCard();
  return (
    <>
      <Hero />
      <LiveBasket card={data === null ? null : heroCardPropsOf(data)} vault={data?.address ?? ''} />
    </>
  );
}
