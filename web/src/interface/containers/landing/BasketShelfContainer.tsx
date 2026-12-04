'use client';

import { useEffect, useState } from 'react';
import { BasketShelf } from '../../ui/organisms/landing/BasketShelf/BasketShelf';
import { shelfBasketsOf, type ShelfBasket } from './shelfBaskets';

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

  return <BasketShelf baskets={baskets} />;
}
