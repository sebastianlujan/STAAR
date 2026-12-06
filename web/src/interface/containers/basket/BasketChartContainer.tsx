'use client';

import dynamic from 'next/dynamic';
import { useMemo, useRef, useState } from 'react';
import type { HistoryRange } from '../../../application/ports/marketData';
import type { ChartPoint } from '../../../application/use-cases/getBasketHistory';
import { watchBasketExplainer } from '../../../application/use-cases/explainerView';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { Button } from '../../ui/atoms/Button';
import { Icon } from '../../ui/atoms/Icon';
import { Skeleton } from '../../ui/atoms/Skeleton';
import { RangeTabs } from '../../ui/molecules/RangeTabs';
import { AnalyticsDialog, type AnalyticsTab } from '../../ui/organisms/basket/AnalyticsDialog/AnalyticsDialog';
import type { PaneSeries } from '../../ui/organisms/basket/PriceChart/PriceChart';
import { formatOf, seriesOf, summaryOf } from './chartData';
import { useAssetHistory, useLegSymbols, useLegUnits } from './BasketExplainersContainer';
import { useBenchmark } from './useBenchmark';
import { useHistory } from './useHistory';
import { useWatched } from '../shared/useWatched';
import styles from './BasketChartContainer.module.css';

const PriceChart = dynamic(() => import('../../ui/organisms/basket/PriceChart/PriceChart').then((m) => m.PriceChart), {
  ssr: false,
  loading: () => <Skeleton lines={1} label="Loading chart" />,
});
const RANGES: readonly HistoryRange[] = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];
const usd = formatOf('USD');
const indexed = formatOf('Index');
const dateOf = (t: number, range: HistoryRange) => new Date(t * 1000).toISOString().slice(0, range === '1D' ? 16 : 10).replace('T', ' ');

export type BasketChartContainerProps = { address: Address; symbol: string };

export function BasketChartContainer({ address, symbol }: BasketChartContainerProps) {
  const [range, setRange] = useState<HistoryRange>('1M');
  const [attempt, setAttempt] = useState(0);
  const [showBenchmark, setShowBenchmark] = useState(false);
  const [analytics, setAnalytics] = useState<AnalyticsTab | null>(null);
  const [inspected, setInspected] = useState<number | null>(null);
  const [announced, setAnnounced] = useState('');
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
  const historyOf = useAssetHistory(address, !demo && analytics !== null);
  const first = view?.points[0]?.usd;
  const last = view?.points.at(-1)?.usd;
  const change = first && typeof last === 'number' ? (last / first - 1) * 100 : null;
  const values = view?.points.map((p) => p.usd) ?? [];
  // the inspect readout names the date and USD value, plus the rebased index while SPY is compared (v5.js inspect)
  const readoutOf = (p: ChartPoint | undefined) => (p && view ? `${dateOf(p.t, view.range)} · ${usd(p.usd)}${benchmarkOn ? ` · index ${indexed(p.index)}` : ''}` : '');
  const select = (next: HistoryRange) => {
    setInspected(null);
    setRange(next);
  };
  const scrub = (time: number | null, keyboard = false) => {
    setInspected(time);
    if (keyboard) setAnnounced(readoutOf(view?.points.find((p) => p.t === time)));
  };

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
        <RangeTabs ranges={RANGES} active={range} onSelect={select} />
      </div>
      {history.status === 'loading' ? <div className={styles.loading}><Skeleton lines={3} label={`Loading ${range} history`} /></div> : null}
      {history.status === 'error' ? <div role="alert" className={styles.error}><p>The {range} history could not be loaded. Other ranges still work.</p><Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>Retry</Button></div> : null}
      {view && view.points.length === 0 ? <p className={styles.empty}>No history for {view.range} yet.</p> : null}
      {view && view.points.length > 0 ? <figure className={styles.figure}>
        <PriceChart onScrub={scrub} points={points} format={format} panes={panes} label={`${symbol} value history. ${summaryOf(view, unit)} Use left and right arrows to inspect points.`} />
        <p className={styles.inspect}>{readoutOf(view.points.find((p) => p.t === inspected))}</p>
        <figcaption><span>{benchmarkOn ? 'Both series start at 100' : 'Value per share · USD'}</span><span>{demo ? 'Illustrative history · source age unavailable' : 'Oracle price history'}{showBenchmark && !benchmarkOn ? ' · SPY unavailable in this range' : ''}</span></figcaption>
      </figure> : null}
      <p className={styles.srOnly} aria-live="polite">{announced}</p>
      <details className={styles.details}>
        <summary>Data details</summary>
        {view && values.length > 0 ? (
          <p className={styles.detailRow}>
            <span>{demo ? 'Example low' : 'Low'} <b>{usd(Math.min(...values))}</b></span>
            <span>{demo ? 'Example high' : 'High'} <b>{usd(Math.max(...values))}</b></span>
            <span><b>{values.length}</b> {view.range === '1D' ? 'intraday' : demo ? 'daily' : 'oracle'} points</span>
            <span>{dateOf(view.points[0]!.t, view.range)} to {dateOf(view.points.at(-1)!.t, view.range)}</span>
          </p>
        ) : null}
        <p>Value per share is the reference value of underlying assets per share, in USD. It is not an executable trade price.</p>
        <p>{demo ? 'Reference captured 4 Dec 2026 from a local fork interface. Underlying source as-of unknown.' : 'The current value is read from the configured data source. The history contains available oracle observations; it is not a promise of execution at that price.'}</p>
        <p>The percentage change uses the first and last visible points. With SPY comparison enabled, both series start at 100 so their relative changes can be compared.{demo ? ' The history is synthetic, not measured performance.' : ''}</p>
      </details>
      <AnalyticsDialog open={analytics !== null} tab={analytics ?? 'compare'} onTab={setAnalytics} onClose={() => { setAnalytics(null); compareButton.current?.focus(); }} symbol={symbol} legs={explainer.status === 'ready' ? explainer.value.legs : null} symbols={symbols} units={units} demo={demo} historyOf={historyOf} />
    </section>
  );
}
