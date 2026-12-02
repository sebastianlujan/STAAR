import type { FreezeView } from '../../domain/freeze';
import type { GradeView } from '../../domain/grade';
import { changeOf, indexOf } from '../../domain/nav';
import type { Address, Pips, Wad } from '../../domain/types';
import { wadToNumber } from '../../domain/wad';
import type { Ports } from '../ports/ports';
import { listMarkets, type MarketLeg } from './listMarkets';

export type HeroCardData = {
  address: Address;
  symbol: string;
  legs: readonly MarketLeg[];
  navWad: Wad;
  change: Wad | null;
  index: readonly number[];
  grade: GradeView;
  feePips: Pips;
  freeze: FreezeView;
};

export async function heroCardOf(ports: Pick<Ports, 'marketData' | 'risk' | 'seat'>): Promise<HeroCardData | null> {
  const basket = (await listMarkets(ports)).find((row) => row.kind === 'basket');
  if (basket?.kind !== 'basket' || basket.navWad === null) return null;
  const { points } = await ports.marketData.history(basket.address, '1W');
  const base = points[0]?.navWad ?? basket.navWad;
  return {
    address: basket.address,
    symbol: basket.symbol,
    legs: basket.legs,
    navWad: basket.navWad,
    change: changeOf(basket.navWad, base),
    index: points.flatMap((p) => {
      const level = indexOf(p.navWad, base);
      return level === null ? [] : [wadToNumber(level)];
    }),
    grade: basket.grade,
    feePips: basket.feePips,
    freeze: basket.freeze,
  };
}
