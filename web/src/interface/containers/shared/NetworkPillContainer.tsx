'use client';

import type { ReactNode } from 'react';
import type { DataSource } from '../../composition';
import { useServices } from '../../ServicesProvider';
import { Badge } from '../../ui/atoms/Badge/Badge';

export function networkOf(source: DataSource | null): string | null {
  if (source === null) return null;
  return source.kind === 'fork' ? source.chainName : 'Simulation';
}

export function NetworkPillContainer({ render = (label: string) => <Badge>{label}</Badge> }: { render?: (label: string) => ReactNode }) {
  const services = useServices();
  const label = networkOf(services.status === 'ready' ? services.services.source : null);
  return label === null ? null : render(label);
}
