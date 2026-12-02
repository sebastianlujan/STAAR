import type { ScenarioEvent } from '../../application/ports/scenario';
import { initialScenario, stepScenario, type ScenarioEvent as DomainEvent, type ScenarioState } from '../../domain/scenario';
import { DEFAULT_HYSTERESIS_S } from '../../domain/grade';
import { isMarketOpen } from '../../domain/time';
import type { Seconds } from '../../domain/types';
import { anchorPrices, stepPrices, type Prices } from './market';
import { mulberry32 } from './prng';

export type EngineSnapshot = {
  now: Seconds;
  prices: Prices;
  updatedAt: Seconds;
  marketOpen: boolean;
  feedStale: boolean;
  scenario: ScenarioState;
};
export type Schedule = (tick: () => void, everyMs: number) => () => void;
export type DemoEngine = {
  snapshot(): EngineSnapshot;
  subscribe(listener: (snapshot: EngineSnapshot) => void): () => void;
  apply(event: ScenarioEvent): void;
  tick(): void;
};
export type EngineOptions = { seed: number; now: Seconds; schedule?: Schedule };

const STORM_VOL = 0.65;
const CALM_VOL = 0.24;
const DAY_S = 86_400;
const TICK_MS = 1000;

const everyMs: Schedule = (tick, ms) => {
  const id = setInterval(tick, ms);
  return () => clearInterval(id);
};

const domainEvents = (event: ScenarioEvent): DomainEvent[] => {
  switch (event.kind) {
    case 'setVol':
      return [{ type: 'snapshot', vol: event.vol }];
    case 'storm':
      return [{ type: 'snapshot', vol: STORM_VOL }];
    case 'calm':
      return [{ type: 'snapshot', vol: CALM_VOL }];
    case 'staleFeed':
      return [{ type: 'lag' }];
    case 'resolve':
      return [{ type: 'resolve' }];
    case 'refresh':
      return [{ type: 'refresh' }];
    case 'advanceDays':
      return Array.from({ length: Math.max(1, Math.round((event.days * DAY_S) / DEFAULT_HYSTERESIS_S)) }, () => ({ type: 'advance' }));
    case 'settleSeat':
    case 'endTerm':
      return [];
  }
};

export function createDemoEngine({ seed, now, schedule = everyMs }: EngineOptions): DemoEngine {
  const rng = mulberry32(seed);
  const listeners = new Set<(snapshot: EngineSnapshot) => void>();
  let stopTicker: (() => void) | null = null;
  let state: EngineSnapshot = {
    now,
    prices: anchorPrices,
    updatedAt: now,
    marketOpen: isMarketOpen(now),
    feedStale: false,
    scenario: initialScenario(),
  };

  const publish = (next: EngineSnapshot) => {
    state = next;
    listeners.forEach((notify) => notify(state));
  };

  const tick = () => {
    const at = state.now + 1;
    const open = isMarketOpen(at);
    const moving = open && !state.feedStale;
    publish({
      ...state,
      now: at,
      marketOpen: open,
      prices: stepPrices(state.prices, rng, state.scenario.vol, moving),
      updatedAt: moving ? at : state.updatedAt,
    });
  };

  return {
    snapshot: () => state,
    tick,
    apply(event) {
      const scenario = domainEvents(event).reduce(stepScenario, state.scenario);
      const days = event.kind === 'advanceDays' ? event.days * DAY_S : 0;
      const feedStale = event.kind === 'staleFeed' ? true : event.kind === 'resolve' ? false : state.feedStale;
      publish({ ...state, scenario, feedStale, now: state.now + days, marketOpen: isMarketOpen(state.now + days) });
    },
    subscribe(listener) {
      listeners.add(listener);
      stopTicker ??= schedule(tick, TICK_MS);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stopTicker?.();
          stopTicker = null;
        }
      };
    },
  };
}
