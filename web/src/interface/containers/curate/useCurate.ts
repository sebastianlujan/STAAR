'use client';

import { useEffect, useState } from 'react';
import { watchAccount, watchCurate } from '../../../application/use-cases/listCurate';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { useWatched } from '../shared/useWatched';

export const useCurate = () => useWatched((ports) => watchCurate(ports), 'curate');

export function useSeatAccount(basket: Address) {
  const services = useServices();
  const wallet = services.status === 'ready' ? services.services.wallet : null;
  const [owner, setOwner] = useState<Address | null>(null);
  useEffect(() => {
    if (wallet === null) return undefined;
    const take = (state: ReturnType<typeof wallet.state>) => setOwner(state.kind === 'connected' ? state.address : null);
    take(wallet.state());
    return wallet.watch(take);
  }, [wallet]);
  return useWatched((ports) => (owner === null ? () => () => undefined : watchAccount(ports, basket, owner)), `account:${basket}:${owner}`);
}
