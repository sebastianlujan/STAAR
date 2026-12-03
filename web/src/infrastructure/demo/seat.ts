import type { ScenarioEvent } from '../../application/ports/scenario';
import type { SeatPort, SeatSnapshot } from '../../application/ports/seat';
import { calibratedRentFloors, AUCTION_SECONDS, TERM_SECONDS } from '../../domain/seat';
import type { Address, Seconds } from '../../domain/types';
import { BASKET, DEMO_MANAGER, demoBasketOf, scenarioOf } from './basket';
import type { DemoEngine } from './engine';

const DEMO_LVR_RENT = 45_000_000n;

export type DemoSeat = { port: SeatPort; handle(event: ScenarioEvent): void };

export function createDemoSeat(engine: DemoEngine): DemoSeat {
  let term: { manager: typeof DEMO_MANAGER; end: Seconds } | null = null;

  // the scenario's settleSeat and endTerm seat a curator on the lead basket only
  const read = (basket: Address): SeatSnapshot => {
    const ref = demoBasketOf(basket);
    const snapshot = engine.snapshot();
    const { now } = snapshot;
    const held = ref.address === BASKET ? term : null;
    const seated = held !== null && now < held.end;
    return {
      basket: ref.address,
      block: null,
      now,
      manager: seated ? DEMO_MANAGER : null,
      auction: null,
      term: held,
      rent: seated ? { amount: calibratedRentFloors[scenarioOf(snapshot, ref).stored.notch ?? 11] ?? 0n, donated: 0n, carry: 0n, lastDrip: now } : null,
      minRent: calibratedRentFloors,
      lvrRent: DEMO_LVR_RENT,
      durations: { auction: AUCTION_SECONDS, term: TERM_SECONDS },
    };
  };

  return {
    handle(event) {
      if (event.kind === 'settleSeat') term = { manager: DEMO_MANAGER, end: engine.snapshot().now + TERM_SECONDS };
      if (event.kind === 'endTerm') term = null;
    },
    port: {
      capability: (feature) => (feature === 'keeperRewards' ? 'unavailable' : 'preview'),
      readSeat: async (basket) => read(basket),
      watchSeat: (basket) => (onValue) => {
        onValue(read(basket));
        return engine.subscribe(() => onValue(read(basket)));
      },
      readAccount: async () => ({ refund: 0n, claims: [0n, 0n], operatorSet: false }),
      bid: async () => ({ kind: 'unavailable' }),
      settle: async () => ({ kind: 'unavailable' }),
      payOutRent: async () => ({ kind: 'unavailable' }),
      claimFees: async () => ({ kind: 'unavailable' }),
      withdrawRefund: async () => ({ kind: 'unavailable' }),
    },
  };
}
