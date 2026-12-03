'use client';

import { useEffect, useState } from 'react';
import type { HistoryRange } from '../../../application/ports/marketData';
import { getBasketHistory, type ChartView } from '../../../application/use-cases/getBasketHistory';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';

export type HistoryState = { status: 'loading' } | { status: 'ready'; view: ChartView } | { status: 'error' };

export function useHistory(basket: Address, range: HistoryRange, attempt: number): HistoryState {
  const services = useServices();
  const [state, setState] = useState<HistoryState>({ status: 'loading' });
  const ports = services.status === 'ready' ? services.services.ports : null;

  useEffect(() => {
    if (ports === null) return undefined;
    const controller = new AbortController();
    setState({ status: 'loading' });
    getBasketHistory(ports, basket, range, controller.signal).then(
      (view) => controller.signal.aborted || setState({ status: 'ready', view }),
      () => controller.signal.aborted || setState({ status: 'error' }),
    );
    return () => controller.abort();
  }, [ports, basket, range, attempt]);

  return state;
}
