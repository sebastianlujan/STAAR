import { describe, expect, it, vi } from 'vitest';
import { createAllocationAnalytics } from './http';
import { allocationRequestSchema } from './schema';

const request = { source: 'demo' as const, basket: '0x0000000000000000000000000000000000000b01', amount: 10000 };
describe('allocation analytics boundary', () => {
  it('sends read-only analysis and preserves unavailable state without demo fallback', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: 'unavailable', reason: 'No history' }, { status: 503 }));
    const result = await createAllocationAnalytics(fetcher).compare(request);
    expect(result).toEqual({ status: 'unavailable', reason: 'No history' });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/allocations');
  });
  it('rejects paths, nonfinite inputs, partial costs and unbound live identities', () => {
    for (const invalid of [{ ...request, basket: '../private' }, { ...request, amount: Infinity },
      { ...request, cap: 2 }, { ...request, source: 'live' }, { ...request, costs: { entryUsd: 1 } },
      { ...request, rpc: 'http://private' }]) expect(allocationRequestSchema.safeParse(invalid).success).toBe(false);
    expect(allocationRequestSchema.safeParse({ ...request, source: 'live', chainId: 4663 }).success).toBe(true);
  });
  it('rejects malformed server output', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: 'ready', frontier: [] }));
    await expect(createAllocationAnalytics(fetcher).compare(request)).rejects.toThrow();
  });
});
