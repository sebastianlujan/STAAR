import { describe, expect, it } from 'vitest';
import { overlaysOf } from './overlays';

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
