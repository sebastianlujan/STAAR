'use client';

import { useEffect, useState } from 'react';
import type { MarketRow } from '../../application/use-cases/listMarkets';
import { watchMarkets } from '../../application/use-cases/watchMarkets';
import { useServices } from '../ServicesProvider';

export type MarketsState = { status: 'loading' } | { status: 'ready'; rows: readonly MarketRow[] } | { status: 'error' };

export function useMarkets(): MarketsState {
  const services = useServices();
  const [state, setState] = useState<MarketsState>({ status: 'loading' });
  const ports = services.status === 'ready' ? services.services.ports : null;

  useEffect(() => {
    if (ports === null) return undefined;
    return watchMarkets(ports)(
      (rows) => setState({ status: 'ready', rows }),
      () => setState((current) => (current.status === 'ready' ? current : { status: 'error' })),
    );
  }, [ports]);

  return state;
}
