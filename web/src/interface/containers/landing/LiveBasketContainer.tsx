'use client';

import { useEffect, useState } from 'react';
import type { HeroCardProps } from '../../ui/organisms/landing/HeroCard/HeroCard';
import { LiveBasket } from '../../ui/organisms/landing/LiveBasket/LiveBasket';
import type { LiveHero } from './loadLiveHero';

export function LiveBasketContainer({ card, vault }: { card: HeroCardProps | null; vault: string }) {
  const [live, setLive] = useState<LiveHero | null>(null);

  useEffect(() => {
    let mounted = true;
    // loaded after first paint so the fork stack stays out of the landing bundle
    import('./loadLiveHero')
      .then((module) => module.loadLiveHero())
      .then((hero) => mounted && setLive(hero))
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  return <LiveBasket card={live?.card ?? card} vault={live?.vault ?? vault} />;
}
