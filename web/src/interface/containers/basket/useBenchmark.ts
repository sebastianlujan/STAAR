'use client';

import { useEffect, useState } from 'react';
import type { ChartView } from '../../../application/use-cases/getBasketHistory';
import { getBenchmark, type BenchmarkPoint } from '../../../application/use-cases/getBenchmark';
import { useServices } from '../../ServicesProvider';

const NONE: readonly BenchmarkPoint[] = [];

export type Benchmark = { available: boolean; points: readonly BenchmarkPoint[] };

export function useBenchmark(view: ChartView | null, wanted: boolean): Benchmark {
  const services = useServices();
  const [loaded, setLoaded] = useState<{ view: ChartView; points: readonly BenchmarkPoint[] } | null>(null);
  const ports = services.status === 'ready' ? services.services.ports : null;
  const available = ports !== null && ports.marketData.capability('benchmark') !== 'unavailable';
  const enabled = wanted && available;

  useEffect(() => {
    if (ports === null || view === null || !enabled) return undefined;
    const controller = new AbortController();
    getBenchmark(ports, view, controller.signal).then(
      (points) => controller.signal.aborted || setLoaded({ view, points }),
      () => controller.signal.aborted || setLoaded(null),
    );
    return () => controller.abort();
  }, [ports, view, enabled]);

  // points belong to the view they were read for, so a new range never shows the old line
  return { available, points: enabled && loaded?.view === view ? loaded.points : NONE };
}
