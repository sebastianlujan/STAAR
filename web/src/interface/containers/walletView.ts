import type { FaucetResult, WalletState } from '../../application/ports/wallet';
import type { WalletControlsProps } from '../ui/molecules/WalletControls';

export type WalletActions = { connect: () => void; switchChain: () => void; faucet: () => void };
export type WalletBusy = 'connect' | 'switch' | 'faucet' | null;

const shorten = (address: string) => `${address.slice(0, 6)}...${address.slice(-4)}`;

function noteOf(state: WalletState, faucet: FaucetResult | null): string | null {
  if (state.kind === 'unavailable') return 'No wallet found';
  if (state.kind === 'connected' && !state.onForkChain) return 'Wrong network';
  if (state.kind === 'connected' && faucet !== null) return faucet.kind === 'sent' ? 'Test funds sent' : faucet.message;
  return state.kind === 'connected' ? shorten(state.address) : null;
}

export function walletControlsOf(state: WalletState, busy: WalletBusy, faucet: FaucetResult | null, actions: WalletActions): WalletControlsProps {
  const note = noteOf(state, faucet);
  if (state.kind === 'disconnected') return { action: { label: 'Connect wallet', busy: busy === 'connect', onClick: actions.connect }, faucet: null, note };
  if (state.kind === 'connected' && !state.onForkChain) return { action: { label: 'Switch network', busy: busy === 'switch', onClick: actions.switchChain }, faucet: null, note };
  const cooling = faucet?.kind === 'cooldown';
  return { action: null, faucet: state.kind === 'connected' && !cooling ? { busy: busy === 'faucet', onClick: actions.faucet } : null, note };
}
