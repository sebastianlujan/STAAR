import type { WalletPort } from '../../application/ports/wallet';

export function createDemoWallet(): WalletPort {
  const state = { kind: 'unavailable' } as const;
  return {
    state: () => state,
    watch: () => () => undefined,
    connect: async () => state,
    switchToFork: async () => state,
    send: async () => ({ kind: 'reverted', reason: 'Simulation mode has no wallet.' }),
    claimFaucet: async () => ({ kind: 'failed', message: 'Simulation mode has no faucet.' }),
  };
}
