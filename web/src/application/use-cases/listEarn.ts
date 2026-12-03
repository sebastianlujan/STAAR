import { aprBreakdown, inRangeValueEstimate, type AprBreakdown } from '../../domain/earn';
import { lpFeeOf } from '../../domain/fee';
import { isSeated } from '../../domain/seat';
import type { Address, Pips, Seconds } from '../../domain/types';
import type { Watch } from '../ports/capability';
import type { PoolSnapshot } from '../ports/pool';
import type { Ports } from '../ports/ports';
import { poll } from './poll';
import { riskViewOf } from './riskView';

export const EARN_REFRESH_MS = 5_000;

export type EarnRow = {
  address: Address;
  symbol: string;
  tvl: bigint;
  quoteDecimals: number;
  pool: Pick<PoolSnapshot, 'tick' | 'tickSpacing' | 'currencies'>;
  gradeFeePips: Pips;
  lpFeePips: Pips;
  frozen: boolean;
  seated: boolean;
  rent: { perDay: bigint; termEnd: Seconds } | null;
  now: Seconds;
  apr: AprBreakdown;
};

type Reads = Pick<Ports, 'marketData' | 'risk' | 'seat' | 'pool'>;

export async function listEarn({ marketData, risk, seat, pool }: Reads): Promise<readonly EarnRow[]> {
  const baskets = await marketData.listBaskets();
  const rows = await Promise.all(
    baskets.map(async ({ address, symbol }): Promise<EarnRow | null> => {
      try {
        const [snapshot, seatSnapshot, poolSnapshot] = await Promise.all([risk.readRisk(address), seat.readSeat(address), pool.readPool(address)]);
        const view = riskViewOf(snapshot);
        const { now, rent, term } = seatSnapshot;
        const seated = isSeated(term, now);
        const tvl = inRangeValueEstimate(poolSnapshot.liquidity, poolSnapshot.sqrtPriceX96);
        return {
          address,
          symbol,
          tvl,
          quoteDecimals: poolSnapshot.currencies[1].decimals,
          pool: { tick: poolSnapshot.tick, tickSpacing: poolSnapshot.tickSpacing, currencies: poolSnapshot.currencies },
          gradeFeePips: view.feePips,
          lpFeePips: lpFeeOf(view.feePips, seated),
          frozen: snapshot.onchain.frozen,
          seated,
          rent: seated && rent && term ? { perDay: rent.amount, termEnd: term.end } : null,
          now,
          apr: aprBreakdown(seated, view.feePips, rent?.amount ?? 0n, tvl),
        };
      } catch {
        return null;
      }
    }),
  );
  return rows.filter((row): row is EarnRow => row !== null);
}

export const watchEarn = (ports: Reads, intervalMs = EARN_REFRESH_MS): Watch<readonly EarnRow[]> => poll(() => listEarn(ports), intervalMs);
