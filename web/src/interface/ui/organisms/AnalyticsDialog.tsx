'use client';

import { useEffect, useState } from 'react';
import type { ExplainerView } from '../../../domain/explain';
import { nearestMix, type Selection } from '../../containers/basketModel';
import { AssetDetail } from './AssetDetail';
import { BasketExplainers } from './BasketExplainers';
import { ChartDialog } from './ChartDialog';
import { Frontier } from './Frontier';
import styles from './AnalyticsDialog.module.css';

export type AnalyticsTab = 'compare' | 'composition';
export type AnalyticsDialogProps = { open: boolean; tab: AnalyticsTab; onTab: (tab: AnalyticsTab) => void; onClose: () => void; symbol: string; legs: ExplainerView['legs'] | null; symbols: Readonly<Record<string, string>> };

const NOTE = 'A synthetic model, read-only and not a recommendation. Nothing here trades, rebalances or submits a transaction.';

export function AnalyticsDialog({ open, tab, onTab, onClose, symbol, legs, symbols }: AnalyticsDialogProps) {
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
    <ChartDialog open={open} title={asset ? asset : compare ? 'Compare baskets' : `Inside ${symbol}`} note={NOTE} onClose={onClose} closeLabel="Close basket workspace">
      {asset ? (
        <AssetDetail symbol={asset} basket={symbol} weight={weightOf(asset)} backLabel="← Back to composition" onBack={() => setAsset(null)} />
      ) : (
        <div>
          <div className={styles.mark}>{compare ? 'Synthetic model · preview only' : 'Basket composition'}</div>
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
            <Frontier symbol={symbol} selection={selection} onSelect={setSelection} />
          ) : (
            <div className={styles.composition}>
              <p className={styles.sub}>Open an asset to inspect its role, example history and share of the basket.</p>
              {legs ? <BasketExplainers legs={legs} symbols={symbols} onOpenAsset={setAsset} title={`${legs.length} assets · fixed units per share`} /> : <p className={styles.sub}>Composition is loading.</p>}
              <button type="button" className={styles.text} onClick={() => onTab('compare')}>
                Compare baskets →
              </button>
            </div>
          )}
        </div>
      )}
    </ChartDialog>
  );
}
