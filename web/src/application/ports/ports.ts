import type { FactoryPort } from './factory';
import type { MarketDataPort } from './marketData';
import type { PoolPort } from './pool';
import type { RiskPort } from './risk';
import type { SeatPort } from './seat';
import type { ShortMarketPort } from './shortMarket';
import type { TradePort } from './trade';

export type Ports = {
  marketData: MarketDataPort;
  risk: RiskPort;
  pool: PoolPort;
  seat: SeatPort;
  trade: TradePort;
  shortMarket: ShortMarketPort;
  factory: FactoryPort;
};
