import type { Address, Hex } from '../../domain/types';
import type { Unsubscribe } from './capability';

export type WalletState =
  | { kind: 'unavailable' }
  | { kind: 'disconnected' }
  | { kind: 'connected'; address: Address; onForkChain: boolean };

export type TxRequest = { to: Address; data: Hex; gasMargin?: bigint };
export type TxState =
  | { kind: 'idle' }
  | { kind: 'signing' }
  | { kind: 'pending'; hash: Hex }
  | { kind: 'confirmed'; hash: Hex }
  | { kind: 'reverted'; reason: string };

export type TxProgress = (state: TxState) => void;
export type TokenTransfer = { token: Address; from: Address; to: Address; amount: bigint };
export type WalletReceipt = { status: 'confirmed' | 'reverted'; transfers: readonly TokenTransfer[] };

export type FaucetResult = { kind: 'sent'; hashes: readonly Hex[] } | { kind: 'cooldown'; message: string } | { kind: 'failed'; message: string };

export interface WalletPort {
  state(): WalletState;
  watch(onState: (state: WalletState) => void): Unsubscribe;
  connect(): Promise<WalletState>;
  switchToFork(): Promise<WalletState>;
  send(tx: TxRequest, onState?: TxProgress): Promise<TxState>;
  // Null means pending or unreadable, never a successful transaction.
  receipt?(hash: Hex): Promise<WalletReceipt | null>;
  claimFaucet(): Promise<FaucetResult>;
}
