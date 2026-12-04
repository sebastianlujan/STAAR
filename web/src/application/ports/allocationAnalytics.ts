import type { AllocationCosts, AllocationSnapshot } from '../../domain/allocation';

export type AllocationRequest = {
  basket: string;
  source: 'demo' | 'live';
  chainId?: number;
  amount: number;
  cap?: number;
  snapshotId?: string;
  costs?: AllocationCosts;
};

export interface AllocationAnalyticsPort {
  compare(request: AllocationRequest, signal?: AbortSignal): Promise<AllocationSnapshot>;
}
