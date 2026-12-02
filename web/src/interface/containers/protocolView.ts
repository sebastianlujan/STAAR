import { reasonText } from '../../domain/freeze';
import type { Seconds } from '../../domain/types';
import type { ProtocolRow } from '../../application/use-cases/watchProtocol';
import type { OracleHealthProps } from '../ui/organisms/OracleHealth';

export const ageText = (seconds: Seconds | null): string => {
  if (seconds === null) return 'no reading';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes} min`;
};

export function healthPropsOf({ symbol, health }: ProtocolRow): OracleHealthProps {
  return {
    symbol,
    maxAge: `${health.maxAgeS / 3600} h`,
    legs: health.legs.map(({ symbol: leg, ageS, stale, samples }) => ({ symbol: leg, age: ageText(ageS), stale, samples })),
    marketSamples: health.marketSamples,
    lastSampled: health.lastSampled,
    reasons: health.conditions.map((condition) => {
      const [what, fix] = reasonText(condition);
      return { what, fix };
    }),
    stored: health.storedFrozen ? 'Paused' : 'Open',
    live: health.liveFrozen ? 'would pause' : 'open',
    synced: health.storedFrozen === health.liveFrozen,
  };
}
