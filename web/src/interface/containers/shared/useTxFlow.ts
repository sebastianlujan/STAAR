'use client';

import { useState } from 'react';
import type { TxResult } from '../../../application/ports/capability';
import type { TxProgress } from '../../../application/ports/wallet';
import type { TxStatusProps } from '../../ui/molecules/TxStatus/TxStatus';
import { swapStatusOf } from './ticketView';
import { txStatusOf } from './txView';

export type TxFlow = { status: TxStatusProps | null; busy: boolean; run: (send: (onState: TxProgress) => Promise<TxResult>) => void; reset: () => void };

export function useTxFlow(): TxFlow {
  const [status, setStatus] = useState<TxStatusProps | null>(null);
  const [busy, setBusy] = useState(false);
  const settle = (next: TxStatusProps | null) => {
    setStatus(next);
    setBusy(false);
  };

  return {
    status,
    busy,
    reset: () => settle(null),
    run(send) {
      setBusy(true);
      setStatus(txStatusOf({ kind: 'signing' }));
      send((state) => {
        setStatus(txStatusOf(state));
        setBusy(state.kind === 'signing' || state.kind === 'pending');
      }).then(
        (result) => result.kind !== 'sent' && settle(swapStatusOf(result)),
        () => settle(swapStatusOf({ kind: 'rejected', error: { kind: 'unreachable' } })),
      );
    },
  };
}
