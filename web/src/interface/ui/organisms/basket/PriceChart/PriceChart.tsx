'use client';

import { ColorType, CrosshairMode, LineSeries, LineType, createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Overlays } from '../../../../../domain/overlays';
import { ChartOverlay } from '../../../molecules/ChartOverlay';
import styles from './PriceChart.module.css';

export type ChartSeriesPoint = { time: number; value: number };
// main: drawn over the price line in the top pane; a null value is a gap (whitespace), never interpolated
export type PaneSeries = { id: string; group?: string; main?: boolean; token: '--green' | '--copper' | '--ice'; points: readonly { time: number; value: number | null }[]; step: boolean; format: (value: number) => string };
export type PriceChartProps = {
  points: readonly ChartSeriesPoint[];
  format: (value: number) => string;
  onScrub: (time: number | null, keyboard?: boolean) => void;
  label: string;
  overlays?: Overlays;
  panes?: readonly PaneSeries[];
  tall?: boolean;
};

export function PriceChart({ points, format, onScrub, label, overlays, panes, tall = false }: PriceChartProps) {
  const [api, setApi] = useState<IChartApi | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<'Line'> | null>(null);
  const scrub = useRef(onScrub);
  scrub.current = onScrub;
  const cursor = useRef(-1);

  useEffect(() => {
    const el = host.current;
    if (el === null) return undefined;
    const css = getComputedStyle(el);
    const api = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: css.getPropertyValue('--muted').trim(), fontFamily: css.fontFamily, fontSize: 10, attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { visible: false } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true },
      crosshair: { mode: CrosshairMode.Magnet, horzLine: { visible: false, labelVisible: false } },
      handleScroll: false,
      handleScale: false,
    });
    const line = api.addSeries(LineSeries, { color: css.getPropertyValue('--ice').trim(), lineWidth: 2, lineType: LineType.Curved, priceLineVisible: false, lastValueVisible: false });
    api.subscribeCrosshairMove((param) => scrub.current(param.time === undefined ? null : Number(param.time)));
    chart.current = api;
    series.current = line;
    setApi(api);
    return () => {
      api.remove();
      chart.current = null;
      series.current = null;
      setApi(null);
    };
  }, []);

  useEffect(() => {
    series.current?.applyOptions({ priceFormat: { type: 'custom', formatter: format, minMove: 0.01 } });
    series.current?.setData(points.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    chart.current?.timeScale().fitContent();
  }, [points, format]);

  useEffect(() => {
    const api = chart.current;
    if (api === null || panes === undefined) return undefined;
    const css = getComputedStyle(host.current as HTMLElement);
    const groups = [...new Set(panes.filter((pane) => !pane.main).map((pane) => pane.group ?? pane.id))];
    const added = panes.map((pane) => {
      const line = api.addSeries(LineSeries, { color: css.getPropertyValue(pane.token).trim(), lineWidth: 2, lineType: pane.step ? LineType.WithSteps : LineType.Curved, priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'custom', formatter: pane.format, minMove: 0.001 } }, pane.main ? 0 : groups.indexOf(pane.group ?? pane.id) + 1);
      line.setData(pane.points.map((p) => (p.value === null ? { time: p.time as UTCTimestamp } : { time: p.time as UTCTimestamp, value: p.value })));
      return line;
    });
    api.panes()[0]?.setStretchFactor(3);
    return () => added.forEach((line) => chart.current?.removeSeries(line));
  }, [panes]);

  // arrow keys, Home and End step the crosshair point by point (v5.js inspect, LLD section 10)
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: cursor.current - 1, ArrowRight: cursor.current + 1, Home: 0, End: points.length - 1 };
    const next = steps[event.key];
    const line = series.current;
    if (next === undefined || line === null || points.length === 0) return;
    event.preventDefault();
    cursor.current = Math.max(0, Math.min(points.length - 1, next));
    const point = points[cursor.current]!;
    chart.current?.setCrosshairPosition(point.value, point.time as UTCTimestamp, line);
    onScrub(point.time, true);
  };

  return (
    <div className={styles.frame}>
      <div ref={host} className={styles.chart} data-tall={tall} role="img" aria-label={label} tabIndex={0} onKeyDown={key} onPointerLeave={() => onScrub(null)} />
      {overlays ? <ChartOverlay api={api} overlays={overlays} /> : null}
    </div>
  );
}
