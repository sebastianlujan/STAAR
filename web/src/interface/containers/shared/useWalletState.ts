'use client';

import { useEffect, useState } from 'react';
import type { WalletState } from '../../../application/ports/wallet';
import { useServices } from '../../ServicesProvider';

export function useWalletState(): WalletState {
  const services = useServices();
  const wallet = services.status === 'ready' ? services.services.wallet : null;
  const [state, setState] = useState<WalletState>({ kind: 'unavailable' });
  useEffect(() => {
    if (wallet === null) return undefined;
    setState(wallet.state());
    return wallet.watch(setState);
  }, [wallet]);
  return state;
}
