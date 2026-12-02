import { describe, expect, it, vi } from 'vitest';
import { createForkBlockTicker, type Schedule } from './blockTicker';
import { createForkClient } from './client';
import { createFakeChain } from './testing/fakeChain';

function setup() {
  let height = 100n;
  const { transport, requests } = createFakeChain({ abis: [], block: () => ({ number: height, timestamp: 0n }), answer: () => undefined });
  let tick = () => undefined as void;
  const schedule: Schedule = (run) => ((tick = run), () => undefined);
  const client = createForkClient(transport);
  const ticker = createForkBlockTicker({ client, schedule });
  return { ticker, requests, advance: (n: bigint) => (height = n), tick: async () => (tick(), await new Promise((r) => setTimeout(r, 0))) };
}

describe('block ticker', () => {
  it('emits only on a higher block and never invents a tick', async () => {
    const { ticker, advance, tick } = setup();
    const seen: bigint[] = [];
    ticker.onBlock((b) => seen.push(b));
    await new Promise((r) => setTimeout(r, 0));
    await tick();
    advance(101n);
    await tick();
    await tick();
    expect(seen).toEqual([100n, 101n]);
  });

  it('asks only for the block number', async () => {
    const { ticker, requests } = setup();
    ticker.onBlock(() => undefined);
    await new Promise((r) => setTimeout(r, 0));
    expect(new Set(requests.map((r) => r.method))).toEqual(new Set(['eth_blockNumber']));
  });

  it('goes offline after three failures and recovers', async () => {
    const client = { getBlockNumber: vi.fn().mockRejectedValue(new Error('down')) };
    let tick = () => undefined as void;
    const ticker = createForkBlockTicker({ client: client as never, schedule: (run) => ((tick = run), () => undefined) });
    const health: string[] = [];
    ticker.watchHealth((h) => health.push(h), vi.fn());
    const flush = () => new Promise((r) => setTimeout(r, 0));
    await flush();
    tick();
    await flush();
    expect(health).toEqual(['live']);
    tick();
    await flush();
    expect(health).toEqual(['live', 'offline']);
    client.getBlockNumber.mockResolvedValue(5n);
    tick();
    await flush();
    expect(health).toEqual(['live', 'offline', 'live']);
  });

  it('stops polling when the last subscriber leaves', () => {
    const stop = vi.fn();
    const ticker = createForkBlockTicker({ client: { getBlockNumber: async () => 1n } as never, schedule: () => stop });
    const off = ticker.onBlock(() => undefined);
    const offHealth = ticker.watchHealth(() => undefined, vi.fn());
    off();
    expect(stop).not.toHaveBeenCalled();
    offHealth();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
