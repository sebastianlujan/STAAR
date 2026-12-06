'use client';

import { useEffect, useState } from 'react';
import { quoteShort, type ShortQuoteResult } from '../../../application/use-cases/quoteShort';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { QUOTE_DEBOUNCE_MS } from '../shared/useQuote';

export type ShortQuoteState = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; result: ShortQuoteResult } | { status: 'error' };

export function useShortQuote(basket: Address, collateral: bigint | null, size: bigint | null): ShortQuoteState {
  const services = useServices();
  const [state, setState] = useState<ShortQuoteState>({ status: 'idle' });
  const ports = services.status === 'ready' ? services.services.ports : null;

  useEffect(() => {
    if (ports === null || !collateral || !size) {
      setState({ status: 'idle' });
      return undefined;
    }
    let current = true;
    setState({ status: 'loading' });
    const timer = setTimeout(() => {
      quoteShort(ports, basket, collateral, size).then(
        (result) => current && setState({ status: 'ready', result }),
        () => current && setState({ status: 'error' }),
      );
    }, QUOTE_DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // the inputs are identified by key
  }, [ports, basket, collateral, size]);

  return state;
}
