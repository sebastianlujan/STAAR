'use client';

import { useEffect, useState } from 'react';
import { BasketShelf } from '../../ui/organisms/landing/BasketShelf/BasketShelf';
import { DEMO_SHELF, shelfBasketsOf, type ShelfBasket } from './shelfBaskets';

export function BasketShelfContainer() {
  const [baskets, setBaskets] = useState<ShelfBasket[] | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetch('/config.json', { signal: abort.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((raw) => setBaskets(shelfBasketsOf(raw)))
      .catch(() => {
        if (!abort.signal.aborted) setBaskets([]);
      });
    return () => abort.abort();
  }, []);

  const demo = baskets?.length === 0;
  return <BasketShelf baskets={demo ? DEMO_SHELF : baskets} demo={demo} />;
}
