import type { AllocationAnalyticsPort } from '../../application/ports/allocationAnalytics';
import { allocationSnapshotSchema } from './schema';

export function createAllocationAnalytics(fetcher: typeof fetch = fetch): AllocationAnalyticsPort {
  return {
    async compare(request, signal) {
      const response = await fetcher('/api/allocations', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request), signal,
      });
      const result = allocationSnapshotSchema.parse(await response.json());
      if ('source' in result && (result.source !== request.source || result.basket.toLowerCase() !== request.basket.toLowerCase()
        || (request.source === 'live' && result.chainId !== request.chainId))) {
        throw new Error('Analytics snapshot identity mismatch');
      }
      return result;
    },
  };
}
