import type { Watch } from '../../application/ports/capability';
import type { BlockTicker } from './blockTicker';
import { portErrorOf } from './errors';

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
      } catch (error) {
        if (live) onError(portErrorOf(error));
      }
    };
    void pull();
    const stop = ticker.onBlock(() => void pull());
    return () => {
      live = false;
      stop();
    };
  };
