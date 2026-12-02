'use client';

import { ColorType, CrosshairMode, LineSeries, LineType, createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import styles from './PriceChart.module.css';

export type ChartSeriesPoint = { time: number; value: number };
export type PriceChartProps = {
  points: readonly ChartSeriesPoint[];
  step: boolean;
  format: (value: number) => string;
  onScrub: (time: number | null) => void;
  label: string;
};

export function PriceChart({ points, step, format, onScrub, label }: PriceChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<'Line'> | null>(null);
  const scrub = useRef(onScrub);
  scrub.current = onScrub;

  useEffect(() => {
    const el = host.current;
    if (el === null) return undefined;
    const css = getComputedStyle(el);
    const api = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: css.getPropertyValue('--muted').trim(), fontFamily: css.fontFamily, attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { visible: false } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true },
      crosshair: { mode: CrosshairMode.Magnet, horzLine: { visible: false, labelVisible: false } },
      handleScroll: false,
      handleScale: false,
    });
    const line = api.addSeries(LineSeries, { color: css.getPropertyValue('--ice').trim(), lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
    api.subscribeCrosshairMove((param) => scrub.current(param.time === undefined ? null : Number(param.time)));
    chart.current = api;
    series.current = line;
    return () => {
      api.remove();
      chart.current = null;
      series.current = null;
    };
  }, []);

  useEffect(() => {
    series.current?.applyOptions({ lineType: step ? LineType.WithSteps : LineType.Simple, priceFormat: { type: 'custom', formatter: format, minMove: 0.01 } });
    series.current?.setData(points.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    chart.current?.timeScale().fitContent();
  }, [points, step, format]);

  return <div ref={host} className={styles.chart} role="img" aria-label={label} onPointerLeave={() => onScrub(null)} />;
}
