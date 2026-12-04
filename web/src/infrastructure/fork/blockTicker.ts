import type { Unsubscribe, Watch } from '../../application/ports/capability';
import type { ForkClient } from './client';

export type Health = 'live' | 'offline';
export type Schedule = (tick: () => void, everyMs: number) => () => void;
export type BlockTicker = { onBlock(listener: (block: bigint) => void): Unsubscribe; watchHealth: Watch<Health> };
export type TickerOptions = { client: ForkClient; schedule?: Schedule; everyMs?: number; initialHealth?: Health };

const POLL_MS = 10_000;
const MAX_FAILURES = 3;

const everyMs: Schedule = (tick, ms) => {
  const id = setInterval(tick, ms);
  return () => clearInterval(id);
};

export function createForkBlockTicker({ client, schedule = everyMs, everyMs: period = POLL_MS, initialHealth = 'live' }: TickerOptions): BlockTicker {
  const blockListeners = new Set<(block: bigint) => void>();
  const healthListeners = new Set<(health: Health) => void>();
  let stop: (() => void) | null = null;
  let last: bigint | null = null;
  let failures = 0;
  let health: Health = initialHealth;
  let polling = false;

  const setHealth = (next: Health) => {
    if (next === health) return;
    health = next;
    healthListeners.forEach((notify) => notify(next));
  };

  async function poll() {
    if (polling) return;
    polling = true;
    try {
      const block = await client.getBlockNumber({ cacheTime: 0 });
      failures = 0;
      setHealth('live');
      if (last === null || block > last) {
        last = block;
        blockListeners.forEach((notify) => notify(block));
      }
    } catch {
      failures += 1;
      if (failures >= MAX_FAILURES) setHealth('offline');
    } finally {
      polling = false;
    }
  }

  const retain = (): Unsubscribe => {
    if (stop === null) {
      void poll();
      stop = schedule(() => void poll(), period);
    }
    return () => {
      if (blockListeners.size + healthListeners.size === 0) {
        stop?.();
        stop = null;
      }
    };
  };

  return {
    onBlock(listener) {
      blockListeners.add(listener);
      const release = retain();
      return () => {
        blockListeners.delete(listener);
        release();
      };
    },
    watchHealth(onValue) {
      healthListeners.add(onValue);
      onValue(health);
      const release = retain();
      return () => {
        healthListeners.delete(onValue);
        release();
      };
    },
  };
}
