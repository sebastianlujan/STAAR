'use client';

import { useEffect, useState } from 'react';
import type { Address } from '../../../domain/types';
import type { AllocationSnapshot } from '../../../domain/allocation';
import { createAllocationAnalytics } from '../../../infrastructure/analytics/http';
import { useServices } from '../../ServicesProvider';
import { AllocationExplorer, type AllocationControls } from '../../ui/organisms/basket/AllocationExplorer/AllocationExplorer';

const analytics = createAllocationAnalytics();

export function AllocationContainer({ address }: { address: Address }) {
  const services = useServices();
  const source = services.status === 'ready' ? services.services.source : null;
  const mode = source?.kind === 'fork' ? 'live' : source?.kind === 'demo' ? 'demo' : null;
  const chainId = source?.kind === 'fork' ? source.chainId : undefined;
  const [controls, setControls] = useState<AllocationControls>({ amount: 10000 });
  const [state, setState] = useState<{ key: string; snapshot: AllocationSnapshot | null; busy: boolean }>({ key: '', snapshot: null, busy: true });
  const key = `${mode}:${chainId}:${address}:${controls.amount}:${controls.cap}`;
  useEffect(() => {
    if (mode === null) return;
    const controller = new AbortController();
    setState({ key, snapshot: null, busy: true });
    analytics.compare({ source: mode, basket: address, chainId, ...controls }, controller.signal).then(
      (snapshot) => { if (!controller.signal.aborted) setState({ key, snapshot, busy: false }); },
      () => { if (!controller.signal.aborted) setState({ key, snapshot: { status: 'unavailable', reason: 'Allocation analysis cannot be loaded. Update the comparison to retry.' }, busy: false }); },
    );
    return () => controller.abort();
  }, [address, mode, chainId, controls, key]);
  return <AllocationExplorer snapshot={state.key === key ? state.snapshot : null} busy={state.key !== key || state.busy}
    controls={controls} onCompare={setControls} now={Date.now()} />;
}
