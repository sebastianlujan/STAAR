import { describe, expect, it, vi } from 'vitest';
import type { BlockTicker } from './blockTicker';
import { watchOnBlock } from './watch';

function setup(read: () => Promise<{ block: bigint | null }>) {
  let notify = () => undefined as void;
  const off = vi.fn();
  const ticker: BlockTicker = { onBlock: (listener) => ((notify = () => listener(0n)), off), watchHealth: () => () => undefined };
  const seen: (bigint | null)[] = [];
  const onError = vi.fn();
  const stop = watchOnBlock(ticker, read)((v) => seen.push(v.block), onError);
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { seen, onError, stop, off, block: async () => (notify(), await flush()), flush };
}

describe('watchOnBlock', () => {
  it('emits once per higher block, reading now and on every ticker block', async () => {
    let height = 1n;
    const { seen, block, flush } = setup(async () => ({ block: height }));
    await flush();
    await block();
    height = 2n;
    await block();
    expect(seen).toEqual([1n, 2n]);
  });

  it('reports an unreachable port and stops after unsubscribe', async () => {
    const { onError, stop, off, flush, seen } = setup(async () => Promise.reject(new Error('down')));
    await flush();
    expect(onError).toHaveBeenCalledWith({ kind: 'unreachable' });
    stop();
    expect(off).toHaveBeenCalled();
    expect(seen).toEqual([]);
  });
});
