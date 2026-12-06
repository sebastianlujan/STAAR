'use client';

import { useEffect, useState } from 'react';
import type { WalletState } from '../../../application/ports/wallet';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';

export function useHoldings(token: Address | null, wallet: WalletState, refresh: number): bigint | null {
  return useBalance(token, wallet.kind === 'connected' && wallet.onForkChain ? wallet.address : null, refresh);
}

export function useBalance(token: Address | null, owner: Address | null, refresh: number): bigint | null {
  const services = useServices();
  const trade = services.status === 'ready' ? services.services.ports.trade : null;
  const [balance, setBalance] = useState<bigint | null>(null);
  useEffect(() => {
    setBalance(null);
    if (trade === null || owner === null || token === null) return undefined;
    let current = true;
    trade.balanceOf(token, owner).then((value) => current && setBalance(value), () => current && setBalance(null));
    return () => {
      current = false;
    };
  }, [trade, token, owner, refresh]);
  return balance;
}

// a buy pays currency1 of the basket pool: the basket always sorts below USDG
export function useUsdg(basket: Address): Address | null {
  const services = useServices();
  const pool = services.status === 'ready' ? services.services.ports.pool : null;
  const [usdg, setUsdg] = useState<Address | null>(null);
  useEffect(() => {
    if (pool === null) return undefined;
    let current = true;
    pool.readPool(basket).then((snapshot) => current && setUsdg(snapshot.currencies[1].address), () => current && setUsdg(null));
    return () => {
      current = false;
    };
  }, [pool, basket]);
  return usdg;
}
