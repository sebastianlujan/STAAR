import { heroCardOf, type HeroCardData } from '../../application/use-cases/heroCard';
import { createDemoAdapters } from './index';

const HERO_SEED = 7;

export function loadHeroCard(): Promise<HeroCardData | null> {
  const { marketData, risk, seat } = createDemoAdapters({ seed: HERO_SEED });
  return heroCardOf({ marketData, risk, seat });
}
