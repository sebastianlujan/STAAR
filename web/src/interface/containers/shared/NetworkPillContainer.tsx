'use client';

import type { DataSource } from '../../composition';
import { useServices } from '../../ServicesProvider';
import { Badge } from '../../ui/atoms/Badge/Badge';

export function networkOf(source: DataSource | null): string | null {
  if (source === null) return null;
  return source.kind === 'fork' ? source.chainName : 'Simulation';
}

export function NetworkPillContainer() {
  const services = useServices();
  const label = networkOf(services.status === 'ready' ? services.services.source : null);
  return label === null ? null : <Badge>{label}</Badge>;
}
