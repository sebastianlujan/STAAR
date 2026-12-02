import type { Watch } from '../../application/ports/capability';
import type { BlockTicker } from './blockTicker';

export const watchOnBlock =
  <T extends { block: bigint | null }>(ticker: BlockTicker, read: () => Promise<T>): Watch<T> =>
  (onValue, onError) => {
    let live = true;
    let seen = -1n;
    const pull = async () => {
      try {
        const value = await read();
        if (!live || (value.block !== null && value.block <= seen)) return;
        seen = value.block ?? seen;
        onValue(value);
      } catch {
        if (live) onError({ kind: 'unreachable' });
      }
    };
    void pull();
    const stop = ticker.onBlock(() => void pull());
    return () => {
      live = false;
      stop();
    };
  };
