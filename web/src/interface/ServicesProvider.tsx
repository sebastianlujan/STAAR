'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { compose, ConfiguredForkUnavailable, seedOf, type AppServices } from './composition';
import type { Eip1193 } from '../infrastructure/fork/wallet';

export type ServicesState = { status: 'detecting' } | { status: 'ready'; services: AppServices } | { status: 'unavailable'; message: string };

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
    }).catch((error: unknown) => {
      if (mounted) setState({ status: 'unavailable', message: error instanceof ConfiguredForkUnavailable ? error.message : 'The configured data source could not be loaded.' });
    });
    return () => {
      mounted = false;
      dispose();
    };
  }, []);

  return <ServicesContext value={state}>{state.status === 'unavailable' ? <main role="alert" style={{ padding: 32 }}><h1>Connection unavailable</h1><p>{state.message}</p><p>Your configured network and positions have not been replaced with example data.</p><button type="button" onClick={() => window.location.reload()}>Retry connection</button></main> : children}</ServicesContext>;
}

export function useServices(): ServicesState {
  const state = useContext(ServicesContext);
  if (state === null) throw new Error('useServices must be used inside ServicesProvider');
  return state;
}
