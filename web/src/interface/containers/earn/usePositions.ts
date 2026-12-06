'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Position } from '../../../application/ports/pool';
import type { Address, Hex } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { useWalletState } from '../shared/useWalletState';

export function usePositions(basket: Address) {
  const services = useServices();
  const wallet = useWalletState();
  const [positions, setPositions] = useState<readonly Position[]>([]);
  const owner = wallet.kind === 'connected' ? wallet.address : null;
  const ready = services.status === 'ready' ? services.services : null;
  const chainId = ready?.source.kind === 'fork' ? ready.source.chainId : 0;

  const refresh = useCallback(() => {
    if (ready === null || owner === null) return setPositions([]);
    ready.ports.pool.readPositions(basket, ready.positions.read(chainId, owner), owner).then(setPositions, () => undefined);
  }, [ready, owner, basket, chainId]);
  useEffect(refresh, [refresh]);

  // keeps the id of a fresh mint so the list finds it later
  const remember = useCallback(
    async (hash: Hex) => {
      if (ready === null || owner === null) return;
      const tokenId = await ready.ports.pool.mintedPosition(hash).catch(() => null);
      if (tokenId !== null) ready.positions.add(chainId, owner, tokenId);
      refresh();
    },
    [ready, owner, chainId, refresh],
  );
  return { positions, refresh, remember };
}
