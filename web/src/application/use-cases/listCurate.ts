import { epochOf, floorOf, type Floor, type SeatEpoch } from '../../domain/seat';
import type { Address, Pips, Seconds, TokenRef } from '../../domain/types';
import type { Watch } from '../ports/capability';
import type { Ports } from '../ports/ports';
import { poll } from './poll';
import { riskViewOf } from './riskView';

export const CURATE_REFRESH_MS = 5_000;

const ZERO: Address = '0x0000000000000000000000000000000000000000';

export type CurateRow = {
  address: Address;
  symbol: string;
  epoch: SeatEpoch;
  now: Seconds;
  floor: Floor;
  gradeFeePips: Pips;
  frozen: boolean;
  currencies: readonly [TokenRef, TokenRef];
};

type Reads = Pick<Ports, 'marketData' | 'risk' | 'seat' | 'pool'>;

export async function listCurate({ marketData, risk, seat, pool }: Reads): Promise<readonly CurateRow[]> {
  const baskets = await marketData.listBaskets();
  const rows = await Promise.all(
    baskets.map(async ({ address, symbol }): Promise<CurateRow | null> => {
      try {
        const [snapshot, seatSnapshot, poolSnapshot] = await Promise.all([risk.readRisk(address), seat.readSeat(address), pool.readPool(address)]);
        const { now, auction, term, minRent, lvrRent } = seatSnapshot;
        return {
          address,
          symbol,
          epoch: epochOf(auction ?? { bidder: ZERO, end: 0, amount: 0n }, term ?? { manager: ZERO, end: 0 }, now),
          now,
          floor: floorOf(minRent[snapshot.onchain.notch] ?? 0n, lvrRent),
          gradeFeePips: riskViewOf(snapshot).feePips,
          frozen: snapshot.onchain.frozen,
          currencies: poolSnapshot.currencies,
        };
      } catch {
        return null;
      }
    }),
  );
  return rows.filter((row): row is CurateRow => row !== null);
}

export const watchCurate = (ports: Reads, intervalMs = CURATE_REFRESH_MS): Watch<readonly CurateRow[]> => poll(() => listCurate(ports), intervalMs);

export const watchAccount = ({ seat }: Pick<Ports, 'seat'>, basket: Address, owner: Address, intervalMs = CURATE_REFRESH_MS) =>
  poll(() => seat.readAccount(basket, owner), intervalMs);
