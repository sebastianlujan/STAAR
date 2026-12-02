import { ContractFunctionRevertedError, ContractFunctionZeroDataError, ExecutionRevertedError, createPublicClient, http, type Transport } from 'viem';
import type { Address } from '../../domain/types';
import { isAllowedRpcUrl } from '../config';

export const BATCH_SIZE = 50;
const TIMEOUT_MS = 10_000;

export function forkTransport(rpc: string, origin: string): Transport {
  if (!isAllowedRpcUrl(rpc, origin)) throw new Error('rpc is not same-origin');
  return http(new URL(rpc, origin).href, { batch: { batchSize: BATCH_SIZE }, timeout: TIMEOUT_MS });
}

export const createForkClient = (transport: Transport) => createPublicClient({ transport });
export type ForkClient = ReturnType<typeof createForkClient>;

const REVERTS = [ContractFunctionRevertedError, ContractFunctionZeroDataError, ExecutionRevertedError];

// A call that reverted or returned nothing is data; a lost connection is not
export const isRevert = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'walk' in error && typeof error.walk === 'function'
    ? error.walk((cause: unknown) => REVERTS.some((kind) => cause instanceof kind)) !== null
    : false;

export const lower = (address: Address): Address => address.toLowerCase() as Address;

export const orNull = <T>(read: Promise<T>): Promise<T | null> =>
  read.catch((error: unknown) => {
    if (isRevert(error)) return null;
    throw error;
  });
