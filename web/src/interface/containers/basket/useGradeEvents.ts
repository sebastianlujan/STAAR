'use client';

import { useEffect, useState } from 'react';
import type { HistoryRange } from '../../../application/ports/marketData';
import { getGradeEvents, type GradeEvents } from '../../../application/use-cases/getGradeEvents';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';

const PENDING: GradeEvents = { status: 'ready', events: [] };

export function useGradeEvents(basket: Address, range: HistoryRange): GradeEvents {
  const services = useServices();
  const [state, setState] = useState<GradeEvents>(PENDING);
  const ports = services.status === 'ready' ? services.services.ports : null;

  useEffect(() => {
    if (ports === null) return undefined;
    let current = true;
    getGradeEvents(ports, basket, range).then(
      (next) => current && setState(next),
      () => current && setState(PENDING),
    );
    return () => {
      current = false;
    };
  }, [ports, basket, range]);

  return state;
}
