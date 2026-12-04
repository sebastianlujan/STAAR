import type { HeroCardData } from '../../../application/use-cases/heroCard';
import { changeText, navText } from '../../../domain/display';
import { feeText } from '../../../domain/fee';
import type { HeroCardProps } from '../../ui/organisms/landing/HeroCard/HeroCard';

export const heroCardPropsOf = (data: HeroCardData, source: 'demo' | 'live' = 'demo'): HeroCardProps => ({
  symbol: data.symbol,
  legs: data.legs,
  grade: data.grade,
  fee: feeText(data.feePips),
  nav: navText(data.navWad),
  change: changeText(data.change ?? 0n),
  index: data.index,
  source,
  status: source === 'live' ? data.freeze.state : undefined,
});
