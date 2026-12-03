'use client';

import { useEffect, useState } from 'react';
import type { HistoryRange } from '../../../application/ports/marketData';
import { getLegHistory, type LegLine } from '../../../application/use-cases/getLegHistory';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';

export function useLegHistory(basket: Address, range: HistoryRange, enabled: boolean): readonly LegLine[] {
  const services = useServices();
  const [lines, setLines] = useState<readonly LegLine[]>([]);
  const ports = services.status === 'ready' ? services.services.ports : null;

  useEffect(() => {
    if (ports === null || !enabled) return undefined;
    const controller = new AbortController();
    getLegHistory(ports, basket, range, controller.signal).then(
      (next) => controller.signal.aborted || setLines(next),
      () => controller.signal.aborted || setLines([]),
    );
    return () => controller.abort();
  }, [ports, basket, range, enabled]);

  return lines;
}
