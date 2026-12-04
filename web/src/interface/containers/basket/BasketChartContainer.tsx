'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import type { HistoryRange } from '../../../application/ports/marketData';
import type { Address } from '../../../domain/types';
import { calibratedFeeSchedule } from '../../../domain/fee';
import { feeSeriesOf, overlaysOf } from '../../../domain/overlays';
import { Button } from '../../ui/atoms/Button/Button';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { ComingSoon } from '../../ui/atoms/ComingSoon/ComingSoon';
import type { PaneSeries } from '../../ui/organisms/basket/PriceChart/PriceChart';
import { LegLegend } from '../../ui/molecules/LegLegend/LegLegend';
import { OverlayToggles } from '../../ui/molecules/OverlayToggles/OverlayToggles';
import { RangeTabs } from '../../ui/molecules/RangeTabs/RangeTabs';
import type { Scrub } from './basketHeaderProps';
import { formatOf, seriesOf, summaryOf, type ChartMode } from './chartData';
import { useGradeEvents } from './useGradeEvents';
import { useHistory } from './useHistory';
import { useLegHistory } from './useLegHistory';
import styles from './BasketChartContainer.module.css';

const PriceChart = dynamic(() => import('../../ui/organisms/basket/PriceChart/PriceChart').then((m) => m.PriceChart), {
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
  const format = useMemo(() => formatOf(mode), [mode]);
  const points = useMemo(() => (view ? seriesOf(view, mode) : []), [view, mode]);

  const overlays = useMemo(() => {
    const start = view?.points[0]?.t;
    const end = view?.points.at(-1)?.t;
    return grades.status === 'ready' && start !== undefined && end !== undefined ? overlaysOf(grades.events, start, end) : undefined;
  }, [grades, view]);

  const [shown, setShown] = useState<readonly string[]>([]);
  const legLines = useLegHistory(address, range, shown.includes('constituents'));
  const legKeys = useMemo(() => legLines.slice(0, LEG_TOKENS.length).map(({ symbol }, i) => ({ symbol, token: LEG_TOKENS[i] as (typeof LEG_TOKENS)[number] })), [legLines]);
  const panes = useMemo(() => {
    const start = view?.points[0]?.t;
    const end = view?.points.at(-1)?.t;
    if (!view || start === undefined || end === undefined) return [];
    const index = { id: 'index', token: '--green' as const, points: seriesOf(view, 'Index'), step: false, format: formatOf('Index') };
    const fee = grades.status === 'ready' ? [{ id: 'fee', token: '--copper' as const, points: feeSeriesOf(grades.events, start, end, calibratedFeeSchedule), step: true, format: (v: number) => `${v.toFixed(3)}%` }] : [];
    const legs = shown.includes('constituents') ? legKeys.map(({ symbol, token }, i) => ({ id: `leg-${symbol}`, group: 'constituents', token, points: legLines[i]?.points ?? [], step: false, format: formatOf('Index') })) : [];
    return ([index, ...fee, ...legs] as PaneSeries[]).filter((pane) => shown.includes(pane.group ?? pane.id) && pane.points.length > 0);
  }, [view, grades, shown, legKeys, legLines]);
  const toggles = [
    { id: 'index', label: 'Index', on: shown.includes('index') },
    { id: 'fee', label: 'LP fee', on: shown.includes('fee'), disabled: grades.status === 'unavailable', note: 'Coming soon' },
    { id: 'constituents', label: 'Constituents', on: shown.includes('constituents') },
  ];
  const toggle = (id: string) => setShown((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));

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
        <RangeTabs ranges={MODES} active={mode} onSelect={setMode} label="Chart unit" />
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
      {shown.includes('constituents') && legKeys.length > 0 ? <LegLegend keys={legKeys} /> : null}
      {view && view.points.length === 0 ? <p className={styles.empty}>No history for {view.range} yet.</p> : null}
      {view && view.points.length > 0 ? (
        <figure className={styles.figure}>
          <PriceChart points={points} step={view.step} format={format} onScrub={scrub} overlays={overlays} panes={panes} label={`${symbol} ${summaryOf(view, mode)}`} />
          <figcaption>{summaryOf(view, mode)}</figcaption>
        </figure>
      ) : null}
    </section>
  );
}
