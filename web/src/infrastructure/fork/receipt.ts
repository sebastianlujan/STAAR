import type { TokenTransfer } from '../../application/ports/wallet';
import type { Address } from '../../domain/types';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
type Log = { address: string; topics: readonly (string | undefined)[]; data: string };

export function tokenTransfers(logs: readonly Log[]): readonly TokenTransfer[] {
  return logs.flatMap(({ address, topics, data }) => {
    if (topics.length !== 3 || topics[0] !== TRANSFER || !/^0x[0-9a-fA-F]{64}$/.test(topics[1] ?? '') || !/^0x[0-9a-fA-F]{64}$/.test(topics[2] ?? '') || !/^0x[0-9a-fA-F]{64}$/.test(data)) return [];
    return [{ token: address as Address, from: `0x${topics[1]!.slice(-40)}` as Address, to: `0x${topics[2]!.slice(-40)}` as Address, amount: BigInt(data) }];
  });
}
