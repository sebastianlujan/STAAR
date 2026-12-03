'use client';

import { useEffect, useState } from 'react';
import type { DataSource } from '../composition';
import { useServices } from '../ServicesProvider';
import { DataSourceBadge, type DataSourceBadgeProps } from '../ui/atoms/DataSourceBadge';

export type ForkHealth = 'live' | 'offline';

export function badgeOf(source: DataSource | null, health: ForkHealth): DataSourceBadgeProps {
  if (source === null) return { status: 'checking' };
  if (source.kind === 'demo') return { status: 'demo', detail: `Simulated data, reason: ${source.reason}` };
  return { status: health === 'live' ? 'fork-live' : 'fork-offline', detail: source.chainName };
}

export function DataSourceBadgeContainer() {
  const services = useServices();
  const [health, setHealth] = useState<ForkHealth>('live');
  const source = services.status === 'ready' ? services.services.source : null;

  useEffect(() => (source?.kind === 'fork' ? source.watchHealth(setHealth, () => setHealth('offline')) : undefined), [source]);

  // the top bar pill already says Simulation; the floating badge only reports fork health
  return source?.kind === 'demo' ? null : <DataSourceBadge {...badgeOf(source, health)} />;
}
