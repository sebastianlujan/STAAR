import type { Watch } from '../ports/capability';
import { listMarkets, type MarketRow } from './listMarkets';

export const MARKETS_REFRESH_MS = 5_000;

export const watchMarkets =
  (ports: Parameters<typeof listMarkets>[0], intervalMs = MARKETS_REFRESH_MS): Watch<readonly MarketRow[]> =>
  (onValue, onError) => {
    let active = true;
    const load = () =>
      listMarkets(ports).then(
        (rows) => active && onValue(rows),
        () => active && onError({ kind: 'unreachable' }),
      );
    void load();
    const timer = setInterval(() => void load(), intervalMs);
    return () => {
      active = false;
      clearInterval(timer);
    };
  };
