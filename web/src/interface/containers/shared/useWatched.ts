'use client';

import { useEffect, useState } from 'react';
import type { Ports } from '../../../application/ports/ports';
import type { Watch } from '../../../application/ports/capability';
import { useServices } from '../../ServicesProvider';

export type Watched<T> = { status: 'loading' } | { status: 'ready'; value: T } | { status: 'error' };

export function useWatched<T>(watchOf: (ports: Ports) => Watch<T>, key: string): Watched<T> {
  const services = useServices();
  const [state, setState] = useState<Watched<T>>({ status: 'loading' });
  const ports = services.status === 'ready' ? services.services.ports : null;

  useEffect(() => {
    if (ports === null) return undefined;
    setState({ status: 'loading' });
    const onError = () => setState((current) => (current.status === 'ready' ? current : { status: 'error' }));
    try {
      return watchOf(ports)((value) => setState({ status: 'ready', value }), onError);
    } catch {
      // A live-address route can outlive its source when detection falls back to examples.
      onError();
      return undefined;
    }
    // watchOf is identified by key so callers can pass an inline function
  }, [ports, key]);

  return state;
}
