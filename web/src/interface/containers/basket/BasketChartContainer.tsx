'use client';

import dynamic from 'next/dynamic';
import { useMemo, useRef, useState } from 'react';
import type { HistoryRange } from '../../../application/ports/marketData';
import { watchBasketExplainer } from '../../../application/use-cases/explainerView';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { Button } from '../../ui/atoms/Button/Button';
import { Icon } from '../../ui/atoms/Icon/Icon';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { RangeTabs } from '../../ui/molecules/RangeTabs/RangeTabs';
import { AnalyticsDialog, type AnalyticsTab } from '../../ui/organisms/basket/AnalyticsDialog/AnalyticsDialog';
import type { PaneSeries } from '../../ui/organisms/basket/PriceChart/PriceChart';
import type { Scrub } from './basketHeaderProps';
import { formatOf, seriesOf } from './chartData';
import { useLegSymbols, useLegUnits } from './BasketExplainersContainer';
import { useBenchmark } from './useBenchmark';
import { useHistory } from './useHistory';
import { useWatched } from '../shared/useWatched';
import styles from './BasketChartContainer.module.css';

const PriceChart = dynamic(() => import('../../ui/organisms/basket/PriceChart/PriceChart').then((m) => m.PriceChart), {
  ssr: false,
  loading: () => <Skeleton lines={1} label="Loading chart" />,
});
const RANGES: readonly HistoryRange[] = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];
export type BasketChartContainerProps = { address: Address; symbol: string; onScrub: (scrub: Scrub | null) => void };

export function BasketChartContainer({ address, symbol }: BasketChartContainerProps) {
  const [range, setRange] = useState<HistoryRange>('1M');
  const [attempt, setAttempt] = useState(0);
  const [showBenchmark, setShowBenchmark] = useState(false);
  const [analytics, setAnalytics] = useState<AnalyticsTab | null>(null);
  const compareButton = useRef<HTMLButtonElement>(null);
  const services = useServices();
  const demo = services.status === 'ready' && services.services.source.kind === 'demo';
  const history = useHistory(address, range, attempt);
  const view = history.status === 'ready' ? history.view : null;
  const benchmark = useBenchmark(view, showBenchmark);
  const benchmarkOn = showBenchmark && benchmark.available && benchmark.points.some((p) => p.value !== null);
  const unit = benchmarkOn ? 'Index' : 'USD';
  const format = useMemo(() => formatOf(unit), [unit]);
  const points = useMemo(() => view ? seriesOf(view, unit) : [], [view, unit]);
  const panes = useMemo<PaneSeries[]>(() => benchmarkOn ? [{ id: 'benchmark', main: true, token: '--copper', points: benchmark.points, step: false, format: formatOf('Index') }] : [], [benchmarkOn, benchmark.points]);
  const explainer = useWatched((ports) => watchBasketExplainer(ports, address), `explainer:${address}`);
  const symbols = useLegSymbols(address);
  const units = useLegUnits(address);
  const first = view?.points[0]?.usd;
  const last = view?.points.at(-1)?.usd;
  const change = first && typeof last === 'number' ? (last / first - 1) * 100 : null;

  return (
    <section className={styles.chart} aria-label={`${symbol} price chart`}>
      <div className={styles.summary}>
        <div>
          <h2>Value history</h2>
          <p className={styles.period}>
            <strong className={styles.change} data-direction={change !== null && change >= 0 ? 'up' : 'down'}>{change === null ? '—' : `${change > 0 ? '+' : ''}${change.toFixed(2)}%`}</strong>
            <span>{range} · {demo ? 'illustrative' : 'oracle'}</span>
          </p>
        </div>
        <button ref={compareButton} type="button" className={styles.compare} aria-haspopup="dialog" onClick={() => setAnalytics('compare')}>Compare baskets <Icon name="arrow" size={19} /></button>
      </div>
      <div className={styles.controls}>
        <div className={styles.legend}>
          <span><i aria-hidden="true" />{symbol}</span>
          <button type="button" aria-pressed={benchmarkOn} onClick={() => setShowBenchmark((shown) => !shown)}>
            {showBenchmark ? <><i className={styles.benchmarkLine} aria-hidden="true" />SPY <span aria-hidden="true">×</span><span className={styles.srOnly}>Remove benchmark</span></> : '+ Compare SPY'}
          </button>
        </div>
        <RangeTabs ranges={RANGES} active={range} onSelect={setRange} />
      </div>
      {history.status === 'loading' ? <div className={styles.loading}><Skeleton lines={3} label={`Loading ${range} history`} /></div> : null}
      {history.status === 'error' ? <div role="alert" className={styles.error}><p>The {range} history could not be loaded. Other ranges still work.</p><Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>Retry</Button></div> : null}
      {view && view.points.length === 0 ? <p className={styles.empty}>No history for {view.range} yet.</p> : null}
      {view && view.points.length > 0 ? <figure className={styles.figure}>
        <PriceChart onScrub={() => undefined} points={points} format={format} panes={panes} label={`${symbol} value history`} />
        <figcaption><span>{benchmarkOn ? 'Both series start at 100' : 'Value per share · USD'}</span><span>{demo ? 'Illustrative history' : 'Oracle price history'}{showBenchmark && !benchmarkOn ? ' · SPY unavailable in this range' : ''}</span></figcaption>
      </figure> : null}
      <AnalyticsDialog open={analytics !== null} tab={analytics ?? 'compare'} onTab={setAnalytics} onClose={() => { setAnalytics(null); compareButton.current?.focus(); }} symbol={symbol} legs={explainer.status === 'ready' ? explainer.value.legs : null} symbols={symbols} units={units} />
    </section>
  );
}
