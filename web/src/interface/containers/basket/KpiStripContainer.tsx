'use client';

import type { MarketRow } from '../../../application/use-cases/listMarkets';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { KpiStrip } from '../../ui/organisms/protocol/KpiStrip/KpiStrip';
import { kpiTilesOf } from '../shared/kpiStrip';
import { useEarn } from '../shared/useEarn';

export function KpiStripContainer({ markets }: { markets: readonly MarketRow[] }) {
  const earn = useEarn();
  if (earn.status === 'loading') return <Skeleton lines={1} label="Loading protocol figures" />;
  if (earn.status === 'error') return null;
  return <KpiStrip tiles={kpiTilesOf(markets, earn.value)} />;
}
