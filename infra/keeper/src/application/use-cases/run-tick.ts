import { planDuties, type Address, type Duty, type Snapshot } from '../../domain/duties.ts';
import type { BasketFactory, RiskOracle, SeatAuction } from '../ports/protocol.ts';
import type { Clock, Logger } from '../ports/runtime.ts';
import type { Failure } from './maintenance.ts';
import type { MirrorResult } from './mirror-feeds.ts';

export type RunTickDeps = {
  readonly oracle: RiskOracle;
  readonly factory: BasketFactory;
  readonly seats: SeatAuction;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly mirrorFeeds: () => Promise<MirrorResult[]>;
  readonly sampleReadyDays: () => Promise<bigint[]>;
  readonly settleAuctions: (baskets: readonly Address[]) => Promise<Failure[]>;
  readonly dripRent: (baskets: readonly Address[]) => Promise<Failure[]>;
};

export type TickReport = {
  readonly mirrored: readonly MirrorResult[];
  readonly duties: readonly Duty[];
  readonly sampledDays: readonly bigint[];
  readonly failures: readonly Failure[];
};

const targetsOf = (duties: readonly Duty[], kind: 'settle' | 'drip'): Address[] =>
  duties.flatMap((duty) => (duty.kind === kind ? [duty.basket] : []));

export const createRunTick = (deps: RunTickDeps) => {
  // Baskets are read every tick, since anyone can create one through the factory
  const readSnapshot = async (): Promise<Snapshot> => ({
    nextDay: await deps.oracle.nextDay(),
    baskets: await Promise.all(
      (await deps.factory.baskets()).map(async (basket) => {
        const auction = await deps.seats.auction(basket);
        return { basket, bidder: auction.bidder, auctionEnd: auction.end };
      }),
    ),
  });

  // Order matters: fresh rounds before sampling, sampling before the drip pokes, settling before the new term drips
  return async (): Promise<TickReport> => {
    const mirrored = await deps.mirrorFeeds();
    const duties = planDuties(await readSnapshot(), await deps.clock.now());
    deps.logger.info('planned', { duties: duties.map((duty) => duty.kind).join(',') || 'none' });
    const sampledDays = duties.some((duty) => duty.kind === 'sample') ? await deps.sampleReadyDays() : [];
    const failures = [
      ...(await deps.settleAuctions(targetsOf(duties, 'settle'))),
      ...(await deps.dripRent(targetsOf(duties, 'drip'))),
    ];
    return { mirrored, duties, sampledDays, failures };
  };
};
