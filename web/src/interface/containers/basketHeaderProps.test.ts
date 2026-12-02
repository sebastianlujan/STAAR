import { describe, expect, it } from 'vitest';
import { riskViewOf } from '../../application/use-cases/riskView';
import { navViewOf } from '../../application/use-cases/watchBasketNav';
import { NOW, sampleNav, sampleRisk } from '../../application/testing/fakes';
import { WAD } from '../../domain/wad';
import { basketHeaderProps } from './basketHeaderProps';

describe('basketHeaderProps', () => {
  it('formats the NAV, change and status from the views', () => {
    const props = basketHeaderProps(navViewOf('TECH', sampleNav, 800n * WAD), riskViewOf(sampleRisk));
    expect(props).toMatchObject({ symbol: 'TECH', nav: '$900.00', change: '+12.50%', direction: 'up', grade: { letter: 'C' }, pending: null });
  });

  it('formats a pending upgrade as fee and remaining time', () => {
    const stored = { notch: 7 as const, frozen: false, pendingNotch: 4 as const, pendingSince: NOW - 86_400, pokedAt: NOW };
    const props = basketHeaderProps(navViewOf('TECH', sampleNav, null), riskViewOf({ ...sampleRisk, stored }));
    expect(props.pending).toEqual({ letter: 'B', percent: '0.0127%', remaining: '4 days', estimate: false });
  });
});
