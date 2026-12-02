import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakePorts } from '../testing/fakes';
import { watchMarkets } from './watchMarkets';

afterEach(() => vi.useRealTimers());

describe('watchMarkets', () => {
  it('emits at once and again on every interval until unsubscribed', async () => {
    vi.useFakeTimers();
    const seen: number[] = [];
    const stop = watchMarkets(createFakePorts(), 1000)((rows) => seen.push(rows.length), () => undefined);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(seen).toHaveLength(3);
    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen).toHaveLength(3);
  });

  it('reports an unreachable error when the list cannot be read', async () => {
    const ports = createFakePorts();
    ports.marketData.listBaskets = async () => Promise.reject(new Error('down'));
    const errors: string[] = [];
    const stop = watchMarkets(ports, 1000)(() => undefined, (error) => errors.push(error.kind));
    await vi.waitFor(() => expect(errors).toEqual(['unreachable']));
    stop();
  });
});
