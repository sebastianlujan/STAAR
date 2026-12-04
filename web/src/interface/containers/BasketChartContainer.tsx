'use client';

import dynamic from 'next/dynamic';
import { useId, useMemo, useRef, useState } from 'react';
import type { HistoryRange } from '../../application/ports/marketData';
import { watchBasketExplainer } from '../../application/use-cases/explainerView';
import type { Address } from '../../domain/types';
import { calibratedFeeSchedule } from '../../domain/fee';
import { feeSeriesOf, overlaysOf } from '../../domain/overlays';
import { Button } from '../ui/atoms/Button';
import { Icon } from '../ui/atoms/Icon';
import { Skeleton } from '../ui/atoms/Skeleton';
import { ComingSoon } from '../ui/atoms/ComingSoon';
import { AnalyticsDialog, type AnalyticsTab } from '../ui/organisms/AnalyticsDialog';
import { ChartDialog } from '../ui/organisms/ChartDialog';
import type { PaneSeries } from '../ui/organisms/PriceChart';
import { LegLegend } from '../ui/molecules/LegLegend';
import { OverlayToggles } from '../ui/molecules/OverlayToggles';
import { RangeTabs } from '../ui/molecules/RangeTabs';
import type { Scrub } from './basketHeaderProps';
import { benchmarkKeys, formatOf, seriesOf, smoothed, summaryOf, type ChartMode } from './chartData';
import { useLegSymbols } from './BasketExplainersContainer';
import { useBenchmark } from './useBenchmark';
import { useGradeEvents } from './useGradeEvents';
import { useHistory } from './useHistory';
import { useLegHistory } from './useLegHistory';
import { useWatched } from './useWatched';
import styles from './BasketChartContainer.module.css';

const PriceChart = dynamic(() => import('../ui/organisms/PriceChart').then((m) => m.PriceChart), {
  ssr: false,
  loading: () => <Skeleton lines={1} label="Loading chart" />,
});

const RANGES: readonly HistoryRange[] = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];
// shortcut: three palette tokens, so baskets with more legs show their first three
const LEG_TOKENS = ['--ice', '--copper', '--green'] as const;
const MODES: readonly ChartMode[] = ['USD', 'Index'];
const NOTE = 'Past oracle prices, not a forecast. SPY tracks the S&P 500 index; it is not the index itself.';

export type BasketChartContainerProps = { address: Address; symbol: string; onScrub: (scrub: Scrub | null) => void };

export function BasketChartContainer({ address, symbol, onScrub }: BasketChartContainerProps) {
  const [range, setRange] = useState<HistoryRange>('1D');
  const [mode, setMode] = useState<ChartMode>('USD');
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [more, setMore] = useState(false);
  const moreId = useId();
  const expandButton = useRef<HTMLButtonElement>(null);
  const history = useHistory(address, range, attempt);
  const grades = useGradeEvents(address, range);
  const view = history.status === 'ready' ? history.view : null;
  // SPY starts on: both series read rebased to 100
  const [shown, setShown] = useState<readonly string[]>(['benchmark']);
  const [analytics, setAnalytics] = useState<AnalyticsTab | null>(null);
  const compareButton = useRef<HTMLButtonElement>(null);
  const explainer = useWatched((ports) => watchBasketExplainer(ports, address), `explainer:${address}`);
  const legSymbols = useLegSymbols(address);
  const benchmark = useBenchmark(view, shown.includes('benchmark'));
  const spy = benchmark.points;
  const noRounds = spy.length > 0 && spy.every((p) => p.value === null);
  const benchmarkOn = shown.includes('benchmark') && benchmark.available && !noRounds;
  // the benchmark only reads against the NAV rebased to 100, so it forces the index unit
  const unit: ChartMode = benchmarkOn ? 'Index' : mode;
  const format = useMemo(() => formatOf(unit), [unit]);
  const points = useMemo(() => (view ? seriesOf(view, unit) : []), [view, unit]);
  // stepped oracle rounds are smoothed for drawing only; the legend, caption and scrub read the raw values
  const smooth = view?.step === true;
  const drawn = useMemo(() => (smooth ? smoothed(points) : points), [smooth, points]);
  const spyDrawn = useMemo(() => (smooth ? smoothed(spy) : spy), [smooth, spy]);

  const overlays = useMemo(() => {
    const start = view?.points[0]?.t;
    const end = view?.points.at(-1)?.t;
    return grades.status === 'ready' && start !== undefined && end !== undefined ? overlaysOf(grades.events, start, end) : undefined;
  }, [grades, view]);

  const legLines = useLegHistory(address, range, shown.includes('constituents'));
  const legKeys = useMemo(() => legLines.slice(0, LEG_TOKENS.length).map(({ symbol }, i) => ({ symbol, token: LEG_TOKENS[i] as (typeof LEG_TOKENS)[number] })), [legLines]);
  const panes = useMemo(() => {
    const start = view?.points[0]?.t;
    const end = view?.points.at(-1)?.t;
    if (!view || start === undefined || end === undefined) return [];
    const index = { id: 'index', token: '--green' as const, points: seriesOf(view, 'Index'), step: false, format: formatOf('Index') };
    const fee = grades.status === 'ready' ? [{ id: 'fee', token: '--copper' as const, points: feeSeriesOf(grades.events, start, end, calibratedFeeSchedule), step: true, format: (v: number) => `${Number(v.toFixed(4))}%` }] : [];
    const bench = { id: 'benchmark', main: true, token: '--copper' as const, points: benchmarkOn ? spyDrawn : [], step: false, format: formatOf('Index') };
    const legs = shown.includes('constituents') ? legKeys.map(({ symbol, token }, i) => ({ id: `leg-${symbol}`, group: 'constituents', token, points: legLines[i]?.points ?? [], step: false, format: formatOf('Index') })) : [];
    return ([bench, index, ...fee, ...legs] as PaneSeries[]).filter((pane) => shown.includes(pane.group ?? pane.id) && pane.points.length > 0);
  }, [view, grades, shown, legKeys, legLines, spyDrawn, benchmarkOn]);
  const toggles = [
    { id: 'benchmark', label: 'vs S&P 500', on: benchmarkOn, disabled: !benchmark.available || noRounds, note: benchmark.available ? 'No SPY rounds in this range' : 'Benchmark unavailable' },
    { id: 'index', label: 'Rebased to 100', on: shown.includes('index') },
    { id: 'fee', label: 'LP fee', on: shown.includes('fee'), disabled: grades.status === 'unavailable', note: 'Coming soon' },
    { id: 'constituents', label: 'Constituents', on: shown.includes('constituents') },
  ];
  const toggle = (id: string) => setShown((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  const selectUnit = (next: ChartMode) => {
    setMode(next);
    if (next === 'USD') setShown((now) => now.filter((x) => x !== 'benchmark'));
  };

  const select = (next: HistoryRange) => {
    onScrub(null);
    setRange(next);
  };
  const scrub = (time: number | null) => {
    const point = time === null ? undefined : view?.points.find((p) => p.t === time);
    onScrub(point && view ? { point, range: view.range } : null);
  };

  const first = view?.points[0]?.usd;
  const last = view?.points.at(-1)?.usd;
  const change = first && typeof last === 'number' ? ((last - first) / first) * 100 : null;

  const close = () => {
    setExpanded(false);
    expandButton.current?.focus();
  };

  // the dialog renders its own chart, so the inline one and its expand button stay mounted to take focus back
  const content = (full: boolean) => (
    <>
      <div className={styles.summary}>
        <div>
          <h2>Value history</h2>
          <p className={styles.period}>
            {change === null ? null : (
              <strong className={styles.change} data-direction={change >= 0 ? 'up' : 'down'}>
                {change >= 0 ? '+' : ''}
                {change.toFixed(2)}%
              </strong>
            )}
            <span>{range} · oracle rounds</span>
          </p>
        </div>
        {full ? null : (
          <button ref={compareButton} type="button" className={styles.compare} aria-haspopup="dialog" onClick={() => setAnalytics('compare')}>
            Compare baskets
          </button>
        )}
      </div>
      <div className={styles.controls}>
        <div className={styles.legend}>
          <span>
            <i aria-hidden="true" />
            {symbol}
          </span>
          <button type="button" aria-pressed={benchmarkOn} disabled={!benchmark.available || noRounds} onClick={() => toggle('benchmark')}>
            {benchmarkOn ? '− SPY' : '+ Compare SPY'}
          </button>
        </div>
        <RangeTabs ranges={RANGES} active={range} onSelect={select} />
        <button type="button" className={styles.more} aria-expanded={more} aria-controls={`${moreId}-${full}`} onClick={() => setMore((open) => !open)}>
          More
        </button>
        {full ? null : (
          <button ref={expandButton} type="button" className={styles.expand} aria-label="Expand chart" aria-haspopup="dialog" onClick={() => setExpanded(true)}>
            <Icon name="expand" size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {more ? (
        <div id={`${moreId}-${full}`} className={styles.options}>
          <RangeTabs ranges={MODES} active={unit} onSelect={selectUnit} label="Chart unit" />
          <OverlayToggles toggles={toggles} onToggle={toggle} />
          {grades.status === 'unavailable' ? <ComingSoon capability="comingSoon" note="Grade history" /> : null}
        </div>
      ) : null}
      {history.status === 'loading' ? <Skeleton lines={1} label={`Loading ${range} history`} /> : null}
      {history.status === 'error' ? (
        <div role="alert" className={styles.error}>
          <p>The {range} history could not be loaded. Other ranges still work.</p>
          <Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>
            Retry
          </Button>
        </div>
      ) : null}
      {view && view.points.length === 0 ? <p className={styles.empty}>No history for {view.range} yet.</p> : null}
      {view && view.points.length > 0 ? (
        <figure className={styles.figure}>
          <PriceChart points={drawn} format={format} onScrub={scrub} overlays={overlays} panes={panes} tall={full} label={`${symbol} ${summaryOf(view, unit)}`} />
          <figcaption>
            <span>{unit === 'USD' ? 'Value per share · USD' : 'Rebased to 100'}</span>
            <span>
              {summaryOf(view, unit)}
              {smooth ? ' Smoothed for display.' : null}
            </span>
          </figcaption>
        </figure>
      ) : null}
      {benchmarkOn && view && spy.length > 0 ? <LegLegend keys={benchmarkKeys(symbol, points.map((p) => p.value), spy.map((p) => p.value))} label={`${symbol} against SPY, rebased to 100`} /> : null}
      {shown.includes('constituents') && legKeys.length > 0 ? <LegLegend keys={legKeys} /> : null}
    </>
  );

  return (
    <section className={styles.chart} aria-label={`${symbol} price chart`}>
      {content(false)}
      <ChartDialog open={expanded} title={`${symbol} price chart`} note={NOTE} onClose={close}>
        {content(true)}
      </ChartDialog>
      <AnalyticsDialog
        open={analytics !== null}
        tab={analytics ?? 'compare'}
        onTab={setAnalytics}
        onClose={() => {
          setAnalytics(null);
          compareButton.current?.focus();
        }}
        symbol={symbol}
        legs={explainer.status === 'ready' ? explainer.value.legs : null}
        symbols={legSymbols}
      />
    </section>
  );
}
