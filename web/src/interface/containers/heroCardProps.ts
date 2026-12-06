import type { HeroCardData } from '../../application/use-cases/heroCard';
import { changeText, navText } from '../../domain/display';
import { feeText } from '../../domain/fee';
import { wadToNumber } from '../../domain/wad';
import type { HeroCardProps } from '../ui/organisms/HeroCard';

// the index is relative to its first point; scaling it so the last point equals today's NAV gives USD per share
export const pricesOf = (index: readonly number[], navUsd: number): number[] => {
  const latest = index[index.length - 1];
  return latest ? index.map((level) => (level / latest) * navUsd) : [];
};

export const heroCardPropsOf = (data: HeroCardData, source: 'demo' | 'live' = 'demo'): HeroCardProps => ({
  symbol: data.symbol,
  legs: data.legs,
  grade: data.grade,
  fee: feeText(data.feePips),
  nav: navText(data.navWad),
  change: changeText(data.change ?? 0n),
  prices: pricesOf(data.index, wadToNumber(data.navWad)),
  source,
  status: source === 'live' ? data.freeze.state : undefined,
});
