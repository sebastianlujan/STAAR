'use client';

import { useEffect, useState } from 'react';
import type { SwapRequest } from '../../../application/ports/trade';
import { quoteSwap, type SwapQuote } from '../../../application/use-cases/quoteSwap';
import { useServices } from '../../ServicesProvider';

export const QUOTE_DEBOUNCE_MS = 150;

export type QuoteState = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; quote: SwapQuote } | { status: 'error' };

export function useQuote(request: SwapRequest | null): QuoteState {
  const services = useServices();
  const [state, setState] = useState<QuoteState>({ status: 'idle' });
  const ports = services.status === 'ready' ? services.services.ports : null;
  const key = request && `${request.basket}:${request.side}:${request.amountIn}`;

  useEffect(() => {
    if (ports === null || request === null || request.amountIn <= 0n) {
      setState({ status: 'idle' });
      return undefined;
    }
    let current = true;
    setState({ status: 'loading' });
    const timer = setTimeout(() => {
      quoteSwap(ports, request).then(
        (quote) => current && setState({ status: 'ready', quote }),
        () => current && setState({ status: 'error' }),
      );
    }, QUOTE_DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // the request is identified by key
  }, [ports, key]);

  return state;
}
