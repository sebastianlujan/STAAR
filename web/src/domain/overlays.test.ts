import { describe, expect, it } from 'vitest';
import { calibratedFeeSchedule } from './fee';
import { feeSeriesOf, overlaysOf } from './overlays';

describe('overlaysOf', () => {
  const events = [
    { t: 0, notch: 4, frozen: false },
    { t: 40, notch: 4, frozen: true },
    { t: 70, notch: 7, frozen: false },
  ] as const;

  it('merges same-grade neighbours and marks the change', () => {
    const o = overlaysOf(events, 10, 100);
    expect(o.bands).toEqual([
      { from: 10, to: 70, grade: 'B' },
      { from: 70, to: 100, grade: 'C' },
    ]);
    expect(o.markers).toEqual([{ t: 70, grade: 'C' }]);
  });

  it('keeps frozen spans and clips to the visible window', () => {
    expect(overlaysOf(events, 10, 100).frozen).toEqual([{ from: 40, to: 70 }]);
    expect(overlaysOf(events, 50, 60).bands).toEqual([{ from: 50, to: 60, grade: 'B' }]);
  });

  it('is empty without events', () => {
    expect(overlaysOf([], 0, 10)).toEqual({ bands: [], markers: [], frozen: [] });
  });
});

describe('feeSeriesOf', () => {
  const events = [
    { t: 100, notch: 7 as const, frozen: false },
    { t: 200, notch: 10 as const, frozen: false },
  ];
  it('steps the calibrated fee in percent across the window', () => {
    expect(feeSeriesOf(events, 50, 300, calibratedFeeSchedule)).toEqual([
      { time: 50, value: 0.031 },
      { time: 100, value: 0.031 },
      { time: 200, value: 0.1004 },
      { time: 300, value: 0.1004 },
    ]);
  });
  it('starts from the grade in force when the window opens late', () => {
    expect(feeSeriesOf(events, 150, 300, calibratedFeeSchedule)[0]).toEqual({ time: 150, value: 0.031 });
    expect(feeSeriesOf([], 0, 10, calibratedFeeSchedule)).toEqual([]);
  });
});
