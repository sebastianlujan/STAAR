'use client';

import { useMemo, useState } from 'react';
import type { ExplainerView } from '../../domain/explain';
import type { Address } from '../../domain/types';
import { AssetDetail } from '../ui/organisms/AssetDetail';
import { BasketExplainers } from '../ui/organisms/BasketExplainers';
import { ChartDialog } from '../ui/organisms/ChartDialog';
import { useBasketLegs } from './useBasketLegs';

export function useLegSymbols(address: Address): Readonly<Record<string, string>> {
  const refs = useBasketLegs(address);
  return useMemo(() => Object.fromEntries((refs ?? []).map((l) => [l.token.address.toLowerCase(), l.token.symbol])), [refs]);
}

export function BasketExplainersContainer({ address, legs, basket = '' }: { address: Address; legs: ExplainerView['legs']; basket?: string }) {
  const symbols = useLegSymbols(address);
  const [asset, setAsset] = useState<string | null>(null);
  const weight = legs.find((l) => symbols[l.token.toLowerCase()] === asset)?.weight ?? null;
  return (
    <>
      <BasketExplainers legs={legs} symbols={symbols} onOpenAsset={setAsset} />
      <ChartDialog open={asset !== null} title={asset ?? ''} note="Illustrative asset data, not measured performance." onClose={() => setAsset(null)} closeLabel="Close asset detail" narrow>
        {asset ? <AssetDetail symbol={asset} basket={basket || 'this basket'} weight={weight} backLabel="Back to basket" onBack={() => setAsset(null)} /> : null}
      </ChartDialog>
    </>
  );
}
