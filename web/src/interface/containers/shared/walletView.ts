import type { FaucetResult, WalletState } from '../../../application/ports/wallet';
import type { IconName } from '../../ui/atoms/Icon/Icon';
import type { WalletControlsProps } from '../../ui/molecules/WalletControls/WalletControls';

export type WalletActions = { connect: () => void; switchChain: () => void; faucet: () => void };
export type WalletBusy = 'connect' | 'switch' | 'faucet' | null;

export const shorten = (address: string) => `${address.slice(0, 6)}...${address.slice(-4)}`;

type Note = NonNullable<WalletControlsProps['note']>;

function noteOf(state: WalletState, faucet: FaucetResult | null): Note | null {
  if (state.kind === 'unavailable') return { text: 'No wallet found', icon: 'warning' };
  if (state.kind === 'disconnected') return null;
  if (!state.onForkChain) return { text: 'Wrong network', icon: 'warning' };
  if (faucet === null) return { text: shorten(state.address), icon: 'shield' };
  const icon: IconName = faucet.kind === 'sent' ? 'check' : faucet.kind === 'cooldown' ? 'clock' : 'warning';
  return { text: faucet.kind === 'sent' ? 'Test funds sent' : faucet.message, icon };
}

export function walletControlsOf(state: WalletState, busy: WalletBusy, faucet: FaucetResult | null, actions: WalletActions): WalletControlsProps {
  const note = noteOf(state, faucet);
  if (state.kind === 'disconnected') return { action: { label: 'Connect wallet', busy: busy === 'connect', onClick: actions.connect }, faucet: null, note };
  if (state.kind === 'connected' && !state.onForkChain) return { action: { label: 'Switch network', busy: busy === 'switch', onClick: actions.switchChain }, faucet: null, note };
  const cooling = faucet?.kind === 'cooldown';
  return { action: null, faucet: state.kind === 'connected' && !cooling ? { busy: busy === 'faucet', onClick: actions.faucet } : null, note };
}
