import { describe, expect, it } from 'vitest';
import { activeRouteOf } from './appRoutes';

describe('activeRouteOf', () => {
  it('maps the markets list and basket pages to Markets', () => {
    expect(activeRouteOf('/app')).toBe('markets');
    expect(activeRouteOf('/app/b/0xabc')).toBe('markets');
  });

  it('maps section roots and their children', () => {
    expect(activeRouteOf('/app/earn')).toBe('earn');
    expect(activeRouteOf('/app/curate/seat')).toBe('curate');
    expect(activeRouteOf('/app/observatory')).toBe('observatory');
  });

  it('has no active route outside the app', () => {
    expect(activeRouteOf('/')).toBeNull();
    expect(activeRouteOf('/app/earnings')).toBeNull();
  });
});
