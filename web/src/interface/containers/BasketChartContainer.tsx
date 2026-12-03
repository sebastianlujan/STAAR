'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import type { HistoryRange } from '../../application/ports/marketData';
import type { Address } from '../../domain/types';
import { calibratedFeeSchedule } from '../../domain/fee';
import { feeSeriesOf, overlaysOf } from '../../domain/overlays';
import { Button } from '../ui/atoms/Button';
import { Skeleton } from '../ui/atoms/Skeleton';
import { ComingSoon } from '../ui/atoms/ComingSoon';
import type { PaneSeries } from '../ui/organisms/PriceChart';
import { LegLegend } from '../ui/molecules/LegLegend';
import { OverlayToggles } from '../ui/molecules/OverlayToggles';
import { RangeTabs } from '../ui/molecules/RangeTabs';
import type { Scrub } from './basketHeaderProps';
import { benchmarkKeys, formatOf, seriesOf, summaryOf, type ChartMode } from './chartData';
import { useBenchmark } from './useBenchmark';
import { useGradeEvents } from './useGradeEvents';
import { useHistory } from './useHistory';
import { useLegHistory } from './useLegHistory';
import styles from './BasketChartContainer.module.css';

const PriceChart = dynamic(() => import('../ui/organisms/PriceChart').then((m) => m.PriceChart), {
  ssr: false,
  loading: () => <Skeleton lines={1} label="Loading chart" />,
});

const RANGES: readonly HistoryRange[] = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];
// shortcut: three palette tokens, so baskets with more legs show their first three
const LEG_TOKENS = ['--ice', '--copper', '--green'] as const;
const MODES: readonly ChartMode[] = ['USD', 'Index'];

export type BasketChartContainerProps = { address: Address; symbol: string; onScrub: (scrub: Scrub | null) => void };

export function BasketChartContainer({ address, symbol, onScrub }: BasketChartContainerProps) {
  const [range, setRange] = useState<HistoryRange>('1D');
  const [mode, setMode] = useState<ChartMode>('USD');
  const [attempt, setAttempt] = useState(0);
  const history = useHistory(address, range, attempt);
  const grades = useGradeEvents(address, range);
  const view = history.status === 'ready' ? history.view : null;
  const [shown, setShown] = useState<readonly string[]>([]);
  const benchmark = useBenchmark(view, shown.includes('benchmark'));
  const benchmarkOn = shown.includes('benchmark') && benchmark.available;
  const spy = benchmark.points;
  // the benchmark only reads against the NAV rebased to 100, so it forces the index unit
  const unit: ChartMode = benchmarkOn ? 'Index' : mode;
  const format = useMemo(() => formatOf(unit), [unit]);
  const points = useMemo(() => (view ? seriesOf(view, unit) : []), [view, unit]);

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
    const fee = grades.status === 'ready' ? [{ id: 'fee', token: '--copper' as const, points: feeSeriesOf(grades.events, start, end, calibratedFeeSchedule), step: true, format: (v: number) => `${v.toFixed(3)}%` }] : [];
    const bench = { id: 'benchmark', main: true, token: '--copper' as const, points: spy, step: view.step, format: formatOf('Index') };
    const legs = shown.includes('constituents') ? legKeys.map(({ symbol, token }, i) => ({ id: `leg-${symbol}`, group: 'constituents', token, points: legLines[i]?.points ?? [], step: false, format: formatOf('Index') })) : [];
    return ([bench, index, ...fee, ...legs] as PaneSeries[]).filter((pane) => shown.includes(pane.group ?? pane.id) && pane.points.length > 0);
  }, [view, grades, shown, legKeys, legLines, spy]);
  const toggles = [
    { id: 'benchmark', label: 'vs S&P 500', on: benchmarkOn, disabled: !benchmark.available, note: 'Benchmark unavailable' },
    { id: 'index', label: 'Index', on: shown.includes('index') },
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

  return (
    <section className={styles.chart} aria-label={`${symbol} price chart`}>
      <div className={styles.controls}>
        <RangeTabs ranges={RANGES} active={range} onSelect={select} />
        <RangeTabs ranges={MODES} active={unit} onSelect={selectUnit} label="Chart unit" />
        {grades.status === 'unavailable' ? <ComingSoon capability="comingSoon" note="Grade history" /> : null}
      </div>
      <OverlayToggles toggles={toggles} onToggle={toggle} />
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
          <PriceChart points={points} step={view.step} format={format} onScrub={scrub} overlays={overlays} panes={panes} label={`${symbol} ${summaryOf(view, unit)}`} />
          <figcaption>{summaryOf(view, unit)}</figcaption>
        </figure>
      ) : null}
      {benchmarkOn && view && spy.length > 0 ? <LegLegend keys={benchmarkKeys(symbol, points.map((p) => p.value), spy.map((p) => p.value))} label={`${symbol} against SPY, rebased to 100`} /> : null}
      {shown.includes('constituents') && legKeys.length > 0 ? <LegLegend keys={legKeys} /> : null}
    </section>
  );
}
