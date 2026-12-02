import type { TxRequest, TxState, WalletPort, WalletState } from '../../../application/ports/wallet';
import { ACCOUNT } from './fakeWallet';

export const CONNECTED: WalletState = { kind: 'connected', address: ACCOUNT, onForkChain: true };
export const TX_HASH = `0x${'ab'.repeat(32)}` as const;

export function createRecordingWallet(state: WalletState = { kind: 'disconnected' }, failAt = -1): { wallet: WalletPort; sent: TxRequest[] } {
  const sent: TxRequest[] = [];
  const wallet: WalletPort = {
    state: () => state,
    watch: () => () => undefined,
    connect: async () => state,
    switchToFork: async () => state,
    claimFaucet: async () => ({ kind: 'failed', message: '' }),
    async send(tx, onState): Promise<TxState> {
      sent.push(tx);
      const state: TxState = sent.length - 1 === failAt ? { kind: 'reverted', reason: 'Nope.' } : { kind: 'confirmed', hash: TX_HASH };
      onState?.(state);
      return state;
    },
  };
  return { wallet, sent };
}
