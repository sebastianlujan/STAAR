import { changeOf } from '../../domain/nav';
import type { Address, Seconds, Wad } from '../../domain/types';
import type { Watch } from '../ports/capability';
import type { NavSnapshot } from '../ports/marketData';
import type { Ports } from '../ports/ports';

export type NavView = { symbol: string; navWad: Wad | null; changeWad: Wad | null; marketOpen: boolean; ageSeconds: Seconds | null };

export function navViewOf(symbol: string, snapshot: NavSnapshot, base: Wad | null): NavView {
  const times = snapshot.legs.map((leg) => leg.updatedAt);
  const oldest = times.length === 0 || times.includes(null) ? null : Math.min(...times.filter((t): t is Seconds => t !== null));
  return {
    symbol,
    navWad: snapshot.navWad,
    changeWad: snapshot.navWad === null || base === null ? null : changeOf(snapshot.navWad, base),
    marketOpen: snapshot.marketOpen,
    ageSeconds: oldest === null ? null : Math.max(0, snapshot.now - oldest),
  };
}

export const watchBasketNav =
  ({ marketData }: Pick<Ports, 'marketData'>, basket: Address): Watch<NavView> =>
  (onValue, onError) => {
    let active = true;
    let snapshot: NavSnapshot | null = null;
    let base: Wad | null = null;
    let symbol: string | null = null;
    const emit = () => {
      if (active && snapshot !== null && symbol !== null) onValue(navViewOf(symbol, snapshot, base));
    };
    void marketData.listBaskets().then(
      (list) => {
        const found = list.find((b) => b.address.toLowerCase() === basket.toLowerCase());
        if (found === undefined) return active && onError({ kind: 'invalid', detail: 'unknown basket' });
        symbol = found.symbol;
        return emit();
      },
      () => active && onError({ kind: 'unreachable' }),
    );
    void marketData.history(basket, '1D').then(
      (history) => {
        base = history.points[0]?.navWad ?? null;
        emit();
      },
      () => undefined,
    );
    const stop = marketData.watchNav(basket)((next) => {
      snapshot = next;
      emit();
    }, onError);
    return () => {
      active = false;
      stop();
    };
  };
