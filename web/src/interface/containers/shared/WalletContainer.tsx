'use client';

import { useEffect, useState } from 'react';
import type { FaucetResult, WalletState } from '../../../application/ports/wallet';
import { useServices } from '../../ServicesProvider';
import { WalletHelp } from '../../ui/organisms/shared/WalletHelp/WalletHelp';
import { WalletControls } from '../../ui/molecules/WalletControls';
import { walletControlsOf, type WalletBusy } from './walletView';

export function WalletContainer() {
  const services = useServices();
  const wallet = services.status === 'ready' ? services.services.wallet : null;
  const [state, setState] = useState<WalletState>({ kind: 'unavailable' });
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState<WalletBusy>(null);
  const [faucet, setFaucet] = useState<FaucetResult | null>(null);

  useEffect(() => {
    if (wallet === null) return undefined;
    setState(wallet.state());
    return wallet.watch(setState);
  }, [wallet]);

  if (wallet === null || services.status !== 'ready' || services.services.source.kind === 'demo') return null;

  const run = (kind: Exclude<WalletBusy, null>, work: () => Promise<unknown>) => () => {
    setBusy(kind);
    void work().finally(() => setBusy(null));
  };
  const props = walletControlsOf(state, busy, faucet, {
    connect: state.kind === 'unavailable' ? () => setHelp(true) : run('connect', () => wallet.connect()),
    switchChain: run('switch', () => wallet.switchToFork()),
    faucet: run('faucet', () => wallet.claimFaucet().then(setFaucet)),
  });
  return <><WalletControls {...props} /><WalletHelp open={help} onClose={() => setHelp(false)} /></>;
}
