'use client';

import { useMemo, useState } from 'react';
import { formatAmount } from '../../domain/amount';
import { orderAssets } from '../../domain/basketInfo';
import type { ExplainerView } from '../../domain/explain';
import type { Address } from '../../domain/types';
import { useServices } from '../ServicesProvider';
import { AssetDetail } from '../ui/organisms/AssetDetail';
import { BasketExplainers } from '../ui/organisms/BasketExplainers';
import { AnalyticsDialog, type AnalyticsTab } from '../ui/organisms/AnalyticsDialog';
import { ChartDialog } from '../ui/organisms/ChartDialog';
import { useBasketLegs } from './useBasketLegs';

export function useLegSymbols(address: Address): Readonly<Record<string, string>> {
  const refs = useBasketLegs(address);
  return useMemo(() => Object.fromEntries((refs ?? []).map((l) => [l.token.address.toLowerCase(), l.token.symbol])), [refs]);
}

export function useLegUnits(address: Address): Readonly<Record<string, string>> {
  const refs = useBasketLegs(address);
  return useMemo(() => Object.fromEntries((refs ?? []).map((leg) => [leg.token.symbol, formatAmount(leg.units, 18)])), [refs]);
}

export function BasketExplainersContainer({ address, legs, basket = '' }: { address: Address; legs: ExplainerView['legs'] | null; basket?: string }) {
  const services = useServices();
  const demo = services.status === 'ready' && services.services.source.kind === 'demo';
  const symbols = useLegSymbols(address);
  const units = useLegUnits(address);
  const ordered = legs ? orderAssets(basket, legs, (leg) => symbols[leg.token.toLowerCase()] ?? '') : null;
  const [asset, setAsset] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsTab | null>(null);
  const weight = legs?.find((l) => symbols[l.token.toLowerCase()] === asset)?.weight ?? null;
  return (
    <>
      <BasketExplainers legs={ordered ?? []} symbols={symbols} onOpenAsset={setAsset} onOpenComposition={() => setAnalytics('composition')} />
      {legs === null ? <p role="status">Composition is loading.</p> : null}
      <AnalyticsDialog open={analytics !== null} tab={analytics ?? 'composition'} onTab={setAnalytics} onClose={() => setAnalytics(null)} symbol={basket} legs={ordered} symbols={symbols} units={units} demo={demo} />
      <ChartDialog open={asset !== null} title={asset ?? ''} note={demo ? 'Illustrative asset data, not measured performance.' : ''} onClose={() => setAsset(null)} closeLabel="Close asset detail" variant="asset">
        {asset ? <AssetDetail symbol={asset} basket={basket || 'this basket'} weight={weight} units={units[asset]} demo={demo} backLabel="Back to basket" onBack={() => setAsset(null)} /> : null}
      </ChartDialog>
    </>
  );
}
