import type { FactoryPort } from '../../application/ports/factory';
import type { MarketDataPort } from '../../application/ports/marketData';
import type { PoolPort } from '../../application/ports/pool';
import type { RiskPort } from '../../application/ports/risk';
import type { ScenarioPort } from '../../application/ports/scenario';
import type { SeatPort } from '../../application/ports/seat';
import type { TradePort } from '../../application/ports/trade';
import type { Seconds } from '../../domain/types';
import { DEMO_START } from './basket';
import { createDemoEngine, type Schedule } from './engine';
import { createDemoFactory } from './factory';
import { createDemoMarketData } from './marketData';
import { createDemoPool } from './pool';
import { createDemoRisk } from './risk';
import { createDemoScenario } from './scenario';
import { createDemoSeat } from './seat';
import { createDemoTrade } from './trade';

export type DemoAdapters = {
  marketData: MarketDataPort;
  risk: RiskPort;
  pool: PoolPort;
  seat: SeatPort;
  trade: TradePort;
  scenario: ScenarioPort;
  factory: FactoryPort;
};
export type DemoOptions = { seed: number; now?: Seconds; schedule?: Schedule };

export function createDemoAdapters({ seed, now = DEMO_START, schedule }: DemoOptions): DemoAdapters {
  const engine = createDemoEngine({ seed, now, schedule });
  const seat = createDemoSeat(engine);
  return {
    marketData: createDemoMarketData(engine, seed),
    risk: createDemoRisk(engine),
    pool: createDemoPool(engine),
    seat: seat.port,
    trade: createDemoTrade(engine),
    scenario: createDemoScenario(engine, seat),
    factory: createDemoFactory(engine),
  };
}
