'use client';

import type { IChartApi, Logical, UTCTimestamp } from 'lightweight-charts';
import { useEffect, useState } from 'react';
import type { Overlays } from '../../../../domain/overlays';
import styles from './ChartOverlay.module.css';

export function ChartOverlay({ api, overlays }: { api: IChartApi | null; overlays: Overlays }) {
  const [, redraw] = useState(0);

  useEffect(() => {
    if (api === null) return undefined;
    const bump = () => redraw((n) => n + 1);
    api.timeScale().subscribeVisibleTimeRangeChange(bump);
    api.timeScale().subscribeSizeChange(bump);
    bump();
    return () => {
      api.timeScale().unsubscribeVisibleTimeRangeChange(bump);
      api.timeScale().unsubscribeSizeChange(bump);
    };
  }, [api]);

  if (api === null) return null;
  // events fall between bars, so snap to the nearest bar index
  const x = (t: number) => {
    const index = api.timeScale().timeToIndex(t as UTCTimestamp, true);
    return index === null ? null : api.timeScale().logicalToCoordinate(Number(index) as Logical);
  };
  const span = (from: number, to: number) => {
    const left = x(from);
    const right = x(to);
    return left === null || right === null ? null : { left, width: Math.max(right - left, 0) };
  };

  return (
    <div className={styles.layer} aria-hidden="true">
      {overlays.bands.map((band) => {
        const box = span(band.from, band.to);
        return box && <div key={`b${band.from}`} className={styles.band} data-grade={band.grade} style={box} />;
      })}
      {overlays.frozen.map((range) => {
        const box = span(range.from, range.to);
        return box && <div key={`f${range.from}`} className={styles.frost} style={box} />;
      })}
      {overlays.markers.map((marker) => {
        const left = x(marker.t);
        return left !== null && <div key={`m${marker.t}`} className={styles.marker} style={{ left }}><span>{marker.grade}</span></div>;
      })}
    </div>
  );
}
