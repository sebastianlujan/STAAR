'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import type { HistoryRange } from '../../application/ports/marketData';
import type { Address } from '../../domain/types';
import { overlaysOf } from '../../domain/overlays';
import { Button } from '../ui/atoms/Button';
import { Skeleton } from '../ui/atoms/Skeleton';
import { ComingSoon } from '../ui/atoms/ComingSoon';
import { RangeTabs } from '../ui/molecules/RangeTabs';
import type { Scrub } from './basketHeaderProps';
import { formatOf, seriesOf, summaryOf, type ChartMode } from './chartData';
import { useGradeEvents } from './useGradeEvents';
import { useHistory } from './useHistory';
import styles from './BasketChartContainer.module.css';

const PriceChart = dynamic(() => import('../ui/organisms/PriceChart').then((m) => m.PriceChart), {
  ssr: false,
  loading: () => <Skeleton lines={1} label="Loading chart" />,
});

const RANGES: readonly HistoryRange[] = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];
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
        {grades.status === 'unavailable' ? <ComingSoon capability="unavailable" note="Grade history" /> : null}
      </div>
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
          <PriceChart points={points} step={view.step} format={format} onScrub={scrub} overlays={overlays} label={`${symbol} ${summaryOf(view, mode)}`} />
          <figcaption>{summaryOf(view, mode)}</figcaption>
        </figure>
      ) : null}
    </section>
  );
}
