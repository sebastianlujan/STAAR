import { custom, decodeFunctionData, encodeFunctionResult, numberToHex, type Abi, type Transport } from 'viem';
import type { Address, Hex } from '../../../domain/types';

export type Call = { to: Address; functionName: string; args: readonly unknown[]; block: string };
export type World = {
  abis: readonly Abi[];
  block: () => { number: bigint; timestamp: bigint };
  answer: (call: Call) => unknown;
  storage?: (address: Address, slot: Hex, block: string) => Hex;
  chainId?: bigint;
};
export type Request = { method: string; params: readonly unknown[] };

export const REVERT = Symbol('revert');
export const OFFLINE = Symbol('offline');
export class Revert {
  constructor(readonly data: Hex) {}
}

function decode(abis: readonly Abi[], data: Hex): { abi: Abi; functionName: string; args: readonly unknown[] } {
  for (const abi of abis) {
    try {
      const { functionName, args } = decodeFunctionData({ abi, data });
      return { abi, functionName, args: args ?? [] };
    } catch {
      continue;
    }
  }
  throw new Error(`no ABI for ${data.slice(0, 10)}`);
}

export function createFakeChain(world: World): { transport: Transport; requests: Request[] } {
  const requests: Request[] = [];
  const reply = (method: string, params: readonly unknown[]): unknown => {
    const { number, timestamp } = world.block();
    switch (method) {
      case 'eth_chainId':
        return numberToHex(world.chainId ?? 466399n);
      case 'eth_blockNumber':
        return numberToHex(number);
      case 'eth_getBlockByNumber':
        return { number: numberToHex(number), timestamp: numberToHex(timestamp), hash: `0x${'ab'.repeat(32)}`, transactions: [] };
      case 'eth_getStorageAt':
        return world.storage?.(params[0] as Address, params[1] as Hex, String(params[2])) ?? `0x${'00'.repeat(32)}`;
      case 'eth_call': {
        const { to, data } = params[0] as { to: Address; data: Hex };
        const { abi, functionName, args } = decode(world.abis, data);
        const result = world.answer({ to, functionName, args, block: String(params[1]) });
        if (result === OFFLINE) throw new Error('connection lost');
        if (result === REVERT || result instanceof Revert) throw Object.assign(new Error('execution reverted'), { code: 3, data: result === REVERT ? '0x' : result.data });
        return encodeFunctionResult({ abi, functionName, result } as Parameters<typeof encodeFunctionResult>[0]);
      }
      default:
        throw new Error(`method not allowed: ${method}`);
    }
  };
  const transport = custom({
    async request({ method, params }: { method: string; params?: unknown }) {
      const list = Array.isArray(params) ? params : [];
      requests.push({ method, params: list });
      return reply(method, list);
    },
  }, { retryCount: 0 });
  return { transport, requests };
}
