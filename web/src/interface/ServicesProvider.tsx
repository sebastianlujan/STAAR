'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { compose, seedOf, type AppServices } from './composition';
import type { Eip1193 } from '../infrastructure/fork/wallet';

export type ServicesState = { status: 'detecting' } | { status: 'ready'; services: AppServices };

const ServicesContext = createContext<ServicesState | null>(null);

export function ServicesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ServicesState>({ status: 'detecting' });

  useEffect(() => {
    let mounted = true;
    let dispose = () => undefined as void;
    void compose({ origin: window.location.origin, fetch: window.fetch.bind(window), seed: seedOf(window.location.search), ethereum: (window as Window & { ethereum?: Eip1193 }).ethereum, storage: window.localStorage }).then((services) => {
      if (!mounted) return services.dispose();
      dispose = services.dispose;
      setState({ status: 'ready', services });
    });
    return () => {
      mounted = false;
      dispose();
    };
  }, []);

  return <ServicesContext value={state}>{children}</ServicesContext>;
}

export function useServices(): ServicesState {
  const state = useContext(ServicesContext);
  if (state === null) throw new Error('useServices must be used inside ServicesProvider');
  return state;
}
