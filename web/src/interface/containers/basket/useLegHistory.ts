'use client';

import { useEffect, useState } from 'react';
import type { HistoryRange } from '../../../application/ports/marketData';
import { getLegHistory, type LegLine } from '../../../application/use-cases/getLegHistory';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';

// null until this basket and range are read; a failed read settles to no lines
export function useLegHistory(basket: Address, range: HistoryRange, enabled: boolean): readonly LegLine[] | null {
  const services = useServices();
  const [read, setRead] = useState<{ key: string; lines: readonly LegLine[] } | null>(null);
  const ports = services.status === 'ready' ? services.services.ports : null;
  const key = `${basket}:${range}`;

  useEffect(() => {
    if (ports === null || !enabled) return undefined;
    const controller = new AbortController();
    getLegHistory(ports, basket, range, controller.signal).then(
      (lines) => controller.signal.aborted || setRead({ key, lines }),
      () => controller.signal.aborted || setRead({ key, lines: [] }),
    );
    return () => controller.abort();
  }, [ports, basket, range, enabled, key]);

  return read?.key === key ? read.lines : null;
}
