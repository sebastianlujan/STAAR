'use client';

import { useEffect, useState } from 'react';
import type { DataSource } from '../composition';
import { useServices } from '../ServicesProvider';
import { NetworkChip, type NetworkChipProps } from '../ui/molecules/NetworkChip';
import type { ForkHealth } from './DataSourceBadgeContainer';

// "STARR Robinhood Chain fork" reads as "Robinhood Chain"; whether it is a fork goes in the tooltip
const displayName = (chainName: string) => chainName.replace(/^STARR\s+/i, '').replace(/\s+fork$/i, '');

export function networkChipOf(source: DataSource | null, health: ForkHealth): NetworkChipProps {
  if (source === null) return { name: 'Connecting', state: 'checking', detail: 'Looking for the chain' };
  if (source.kind === 'demo') return { name: 'Simulation', state: 'demo', detail: `Simulated data, reason: ${source.reason}` };
  const fork = /fork$/i.test(source.chainName);
  return {
    name: displayName(source.chainName),
    logo: /robinhood/i.test(source.chainName) ? 'HOOD' : undefined,
    state: health,
    detail: `${fork ? 'Local fork' : source.chainName} · ${health === 'live' ? 'live' : 'not responding'}`,
  };
}

export function NetworkChipContainer() {
  const services = useServices();
  const [health, setHealth] = useState<ForkHealth>('live');
  const source = services.status === 'ready' ? services.services.source : null;

  useEffect(() => (source?.kind === 'fork' ? source.watchHealth(setHealth, () => setHealth('offline')) : undefined), [source]);

  return <NetworkChip {...networkChipOf(source, health)} />;
}
