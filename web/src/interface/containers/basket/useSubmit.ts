'use client';

import { useState } from 'react';
import type { TxResult } from '../../../application/ports/capability';
import type { TxProgress, TxState } from '../../../application/ports/wallet';
import type { TxStatusProps } from '../../ui/molecules/TxStatus/TxStatus';
import { submitStatusOf, type Swapping } from '../shared/ticketView';

// done: the write simulated or confirmed, so a post-trade balance can be shown
export type Submit = { status: TxStatusProps | null; busy: boolean; done: boolean; settled: number; run: (send: (onState: TxProgress) => Promise<TxResult>) => void; reset: () => void };

export function useSubmit(): Submit {
  const [swapping, setSwapping] = useState<Swapping>(null);
  const [progress, setProgress] = useState<TxState>({ kind: 'idle' });
  const [settled, setSettled] = useState(0);
  return {
    status: submitStatusOf(swapping, progress),
    busy: swapping === 'signing',
    done: progress.kind === 'confirmed' || (swapping !== null && swapping !== 'signing' && swapping.kind === 'simulated'),
    settled,
    run: (send) => {
      setSwapping('signing');
      setProgress({ kind: 'idle' });
      send((state) => {
        setProgress(state);
        if (state.kind === 'confirmed') setSettled((count) => count + 1);
      }).then(setSwapping, () => setSwapping({ kind: 'rejected', error: { kind: 'unreachable' } }));
    },
    reset: () => {
      setSwapping(null);
      setProgress({ kind: 'idle' });
    },
  };
}
