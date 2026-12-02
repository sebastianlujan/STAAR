import type { Address } from '../../domain/types';

export interface PositionStore {
  read(chainId: number, owner: Address): readonly bigint[];
  add(chainId: number, owner: Address, tokenId: bigint): void;
}
