import { describe, expect, it } from 'vitest';
import { activeRouteOf } from './appRoutes';

describe('activeRouteOf', () => {
  it('maps the baskets list and basket pages to Baskets', () => {
    expect(activeRouteOf('/app')).toBe('markets');
    expect(activeRouteOf('/app/b/0xabc')).toBe('markets');
  });

  it('maps section roots and their children', () => {
    expect(activeRouteOf('/app/earn')).toBe('earn');
    expect(activeRouteOf('/app/curate/seat')).toBe('curate');
    expect(activeRouteOf('/app/protocol')).toBe('protocol');
    expect(activeRouteOf('/app/portfolio')).toBe('portfolio');
  });

  it('has no active route outside the app', () => {
    expect(activeRouteOf('/')).toBeNull();
    expect(activeRouteOf('/app/earnings')).toBeNull();
  });
});
