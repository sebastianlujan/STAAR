import type { Watch } from '../ports/capability';
import { listMarkets, type MarketRow } from './listMarkets';
import { poll } from './poll';

export const MARKETS_REFRESH_MS = 5_000;

export const watchMarkets = (ports: Parameters<typeof listMarkets>[0], intervalMs = MARKETS_REFRESH_MS): Watch<readonly MarketRow[]> =>
  poll(() => listMarkets(ports), intervalMs);
