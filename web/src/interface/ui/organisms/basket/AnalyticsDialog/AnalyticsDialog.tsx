'use client';

import { useEffect, useState } from 'react';
import type { ExplainerView } from '../../../../../domain/explain';
import { nearestMix, type AssetHistory, type Selection } from '../../../../containers/shared/basketModel';
import { AssetDetail } from '../AssetDetail/AssetDetail';
import { BasketExplainers } from '../BasketExplainers/BasketExplainers';
import { ChartDialog } from '../../shared/ChartDialog/ChartDialog';
import { Frontier } from '../Frontier/Frontier';
import { Arrow } from '../../shared/Workspace/Workspace';
import styles from './AnalyticsDialog.module.css';

export type AnalyticsTab = 'compare' | 'composition';
export type AnalyticsDialogProps = { open: boolean; tab: AnalyticsTab; onTab: (tab: AnalyticsTab) => void; onClose: () => void; symbol: string; legs: ExplainerView['legs'] | null; symbols: Readonly<Record<string, string>>; units?: Readonly<Record<string, string>>; demo?: boolean; historyOf: (symbol: string) => AssetHistory | null | 'loading' };

export function AnalyticsDialog({ open, tab, onTab, onClose, symbol, legs, symbols, units = {}, demo = false, historyOf }: AnalyticsDialogProps) {
  const [selection, setSelection] = useState<Selection>({ kind: 'mix', index: nearestMix(symbol) });
  const [asset, setAsset] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setSelection({ kind: 'mix', index: nearestMix(symbol) });
    setAsset(null);
  }, [open, symbol]);

  const compare = tab === 'compare';
  const weightOf = (s: string) => legs?.find((l) => (symbols[l.token.toLowerCase()] ?? '') === s)?.weight ?? null;

  return (
    <ChartDialog open={open} title={asset ? asset : compare ? 'Compare baskets' : `Inside ${symbol}`} note="" eyebrow={asset ? undefined : compare ? (demo ? 'Synthetic model · preview only' : 'Synthetic assumptions') : 'Basket composition'} onClose={onClose} closeLabel="Close basket workspace" variant={asset ? 'asset' : 'analytics'}>
      {asset ? (
        <AssetDetail symbol={asset} basket={symbol} weight={weightOf(asset)} units={units[asset]} demo={demo} history={historyOf(asset)} backLabel="← Back to composition" onBack={() => setAsset(null)} />
      ) : (
        <div>
          <p className={styles.sub}>{compare ? 'Compare whole baskets and explore hypothetical mixes.' : 'See the assets held inside one basket share.'}</p>
          <div className={styles.tabs} role="group" aria-label="Basket analysis view">
            <button type="button" aria-pressed={!compare} onClick={() => onTab('composition')}>
              Composition
            </button>
            <button type="button" aria-pressed={compare} onClick={() => onTab('compare')}>
              Compare baskets
            </button>
          </div>
          {compare ? (
            <Frontier symbol={symbol} selection={selection} onSelect={setSelection} demo={demo} />
          ) : (
            <div className={styles.composition}>
              {legs ? <BasketExplainers legs={legs} symbols={symbols} onOpenAsset={setAsset} title={`${legs.length} assets · fixed units per share`} composition={symbol} demo={demo} note="Capital values use reference asset prices. Risk shares come from the grade’s volatility inputs." /> : <p className={styles.sub}>Composition is loading.</p>}
              <button type="button" className={styles.text} onClick={() => onTab('compare')}>
                Compare baskets <Arrow />
              </button>
            </div>
          )}
        </div>
      )}
    </ChartDialog>
  );
}
