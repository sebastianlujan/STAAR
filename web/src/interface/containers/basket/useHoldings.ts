'use client';

import { useEffect, useState } from 'react';
import type { WalletState } from '../../../application/ports/wallet';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';

export function useHoldings(basket: Address, wallet: WalletState, refresh: number): bigint | null {
  const services = useServices();
  const trade = services.status === 'ready' ? services.services.ports.trade : null;
  const owner = wallet.kind === 'connected' && wallet.onForkChain ? wallet.address : null;
  const [balance, setBalance] = useState<bigint | null>(null);
  useEffect(() => {
    setBalance(null);
    if (trade === null || owner === null) return undefined;
    let current = true;
    trade.balanceOf(basket, owner).then((value) => current && setBalance(value), () => current && setBalance(null));
    return () => {
      current = false;
    };
  }, [trade, basket, owner, refresh]);
  return balance;
}
