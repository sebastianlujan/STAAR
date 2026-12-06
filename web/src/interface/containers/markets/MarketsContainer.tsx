'use client';

import { useState } from 'react';
import { DEFAULT_QUERY, arrangeMarkets, type MarketsQuery, type SortKey } from '../../../application/use-cases/marketsView';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { MarketsTable } from '../../ui/organisms/markets/MarketsTable/MarketsTable';
import { toTableRow } from './marketsRows';
import { useMarkets } from './useMarkets';

export function MarketsContainer() {
  const markets = useMarkets();
  const [query, setQuery] = useState<MarketsQuery>(DEFAULT_QUERY);

  if (markets.status === 'loading') return <Skeleton lines={5} label="Loading markets" />;
  if (markets.status === 'error') return <p role="alert">Markets could not be read. Retrying.</p>;

  const onSort = (sort: SortKey) =>
    setQuery((q) => ({ ...q, sort, dir: q.sort === sort && q.dir === 'asc' ? 'desc' : 'asc' }));
  return (
    <>
      <MarketsTable
        rows={arrangeMarkets(markets.value, query).map(toTableRow)}
        sort={{ key: query.sort, dir: query.dir }}
        band={query.band}
        text={query.text}
        category={query.category ?? 'All'}
        onCategory={(category) => setQuery((q) => ({ ...q, category }))}
        onSort={onSort}
        onBand={(band) => setQuery((q) => ({ ...q, band }))}
        onText={(text) => setQuery((q) => ({ ...q, text }))}
      />
    </>
  );
}
