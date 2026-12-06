'use client';

import { useEffect, useState } from 'react';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { useWalletState } from '../shared/useWalletState';

const DEMO_OWNER: Address = '0x0000000000000000000000000000000000000000';
const NONE = [null, null] as const;

// both pool currencies; the demo has no wallet, so it reads its fixed demo balances
export function useLpBalances(tokens: readonly [Address, Address]): readonly [bigint | null, bigint | null] {
  const services = useServices();
  const wallet = useWalletState();
  const ready = services.status === 'ready' ? services.services : null;
  const owner = ready?.source.kind === 'demo' ? DEMO_OWNER : wallet.kind === 'connected' && wallet.onForkChain ? wallet.address : null;
  const [balances, setBalances] = useState<readonly [bigint | null, bigint | null]>(NONE);
  const [token0, token1] = tokens;
  useEffect(() => {
    setBalances(NONE);
    if (ready === null || owner === null) return undefined;
    let current = true;
    const read = (token: Address) => ready.ports.trade.balanceOf(token, owner).catch(() => null);
    Promise.all([read(token0), read(token1)]).then(([a, b]) => current && setBalances([a, b]));
    return () => {
      current = false;
    };
  }, [ready, owner, token0, token1]);
  return balances;
}
