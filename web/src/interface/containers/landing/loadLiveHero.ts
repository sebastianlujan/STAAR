import { heroCardOf } from '../../../application/use-cases/heroCard';
import { compose, seedOf } from '../../composition';
import { heroCardPropsOf } from './heroCardProps';
import type { HeroCardProps } from '../../ui/organisms/landing/HeroCard/HeroCard';

export type LiveHero = { card: HeroCardProps; vault: string };

export async function loadLiveHero(): Promise<LiveHero | null> {
  const services = await compose({ origin: window.location.origin, fetch: window.fetch.bind(window), seed: seedOf(window.location.search) });
  try {
    if (services.source.kind !== 'fork') return null;
    const data = await heroCardOf(services.ports);
    return data === null ? null : { card: heroCardPropsOf(data, 'live'), vault: data.address };
  } finally {
    services.dispose();
  }
}
