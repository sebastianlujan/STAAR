import { feeRecipientOf, type FeeRecipient } from '../../domain/fee';
import type { FreezeView } from '../../domain/freeze';
import type { GradeView } from '../../domain/grade';
import { weightsOf } from '../../domain/nav';
import type { Address, Pips, Wad } from '../../domain/types';
import type { Ports } from '../ports/ports';
import { riskViewOf } from './riskView';

export const ILLUSTRATIVE_BASKETS: readonly string[] = ['DEFN', 'HBETA'];

export type MarketLeg = { symbol: string; weight: number };
export type MarketRow =
  | {
      kind: 'basket';
      address: Address;
      symbol: string;
      legs: readonly MarketLeg[];
      navWad: Wad | null;
      grade: GradeView;
      feePips: Pips;
      feeTo: FeeRecipient;
      freeze: FreezeView;
    }
  | { kind: 'unreadable'; address: Address; symbol: string }
  | { kind: 'illustrative'; symbol: string };

type Reads = Pick<Ports, 'marketData' | 'risk' | 'seat'>;

export async function listMarkets({ marketData, risk, seat }: Reads): Promise<readonly MarketRow[]> {
  const baskets = await marketData.listBaskets();
  const rows = await Promise.all(
    baskets.map(async (basket): Promise<MarketRow> => {
      try {
        const [nav, snapshot, seatSnapshot] = await Promise.all([marketData.readNav(basket.address), risk.readRisk(basket.address), seat.readSeat(basket.address)]);
        const view = riskViewOf(snapshot);
        const weights = weightsOf(basket.legs.map((leg, i) => ({ units: leg.units, priceWad: nav.legs[i]?.priceWad ?? 0n })));
        return {
          kind: 'basket',
          address: basket.address,
          symbol: basket.symbol,
          legs: basket.legs.map((leg, i) => ({ symbol: leg.token.symbol, weight: weights[i] ?? 0 })),
          navWad: nav.navWad,
          grade: view.grade,
          feePips: view.feePips,
          feeTo: feeRecipientOf(seatSnapshot.manager),
          freeze: view.freeze,
        };
      } catch {
        return { kind: 'unreadable', address: basket.address, symbol: basket.symbol };
      }
    }),
  );
  const live = new Set(rows.map((row) => row.symbol));
  return [...rows, ...ILLUSTRATIVE_BASKETS.filter((symbol) => !live.has(symbol)).map((symbol): MarketRow => ({ kind: 'illustrative', symbol }))];
}
