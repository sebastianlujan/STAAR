import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AllocationRing, arcsOf, sliceColor } from './AllocationRing';

describe('AllocationRing', () => {
  it('splits the circle in proportion to the values, with a gap between slices', () => {
    const [a, b] = arcsOf([{ key: 'a', value: 3 }, { key: 'b', value: 1 }]);
    const c = 2 * Math.PI * 40;
    expect(a?.offset).toBeCloseTo(0);
    expect(a?.dash).toBeCloseTo(c * 0.75 - 1.6);
    expect(b?.offset).toBeCloseTo(-c * 0.75);
    expect(b?.dash).toBeCloseTo(c * 0.25 - 1.6);
  });

  it('draws nothing for an empty or zero basket instead of dividing by zero', () => {
    expect(arcsOf([{ key: 'a', value: 0 }]).map((x) => x.dash)).toEqual([0]);
  });

  it('cycles the categorical palette and hides the svg from assistive tech', () => {
    expect(sliceColor(0)).toBe('var(--cat-1)');
    expect(sliceColor(8)).toBe('var(--cat-1)');
    expect(renderToStaticMarkup(<AllocationRing slices={[{ key: 'a', value: 1 }]} />)).toContain('aria-hidden="true"');
  });
});
