import { describe, expect, it } from 'vitest';
import type { EarnRow } from '../../../application/use-cases/listEarn';
import { earnPoolOf } from './earnView';

const Q96 = 2n ** 96n;
const usdg = { address: '0x00000000000000000000000000000000000000a2', symbol: 'USDG', decimals: 18 } as const;
const tech = { address: '0x00000000000000000000000000000000000000a1', symbol: 'TECH', decimals: 18 } as const;

const row: EarnRow = {
  address: '0x00000000000000000000000000000000000000b1',
  symbol: 'TECH',
  legs: ['QQQ', 'NVDA'],
  tvl: 12_000n * 10n ** 18n,
  quoteDecimals: 18,
  pool: { tick: -276_325, tickSpacing: 60, currencies: [tech, usdg], sqrtPriceX96: Q96 },
  navWad: 10n ** 18n,
  letter: 'B',
  gradeFeePips: 1_270,
  lpFeePips: 1_270,
  frozen: false,
  seated: false,
  rent: null,
  now: 1_000,
};

const metric = (props: ReturnType<typeof earnPoolOf>, label: string) => props.metrics.find((m) => m.label === label);
const detail = (props: ReturnType<typeof earnPoolOf>, label: string) => props.details.find((d) => d.label === label)?.value;

describe('earnPoolOf', () => {
  it('shows the grade fee, liquidity and an open seat while unseated', () => {
    const props = earnPoolOf(row, 1_000);
    expect(props.thesis).toContain('QQQ, NVIDIA and Tesla');
    expect(metric(props, 'Fee now')).toEqual({ label: 'Fee now', value: 'B · 0.127%', hint: 'Goes to LPs' });
    expect(metric(props, 'In-range liquidity')?.value).toBe('≈ 12,000 USDG');
    expect(metric(props, 'Seat')?.value).toBe('Open');
    expect(props.legs).toEqual(['QQQ', 'NVDA']);
  });

  it('shows the term, the rent per day and the rent paid while seated', () => {
    const seated = { ...row, seated: true, lpFeePips: 0, rent: { perDay: 24n * 10n ** 18n, termEnd: 1_000 + 43_200 } };
    const props = earnPoolOf(seated, 1_000);
    expect(metric(props, 'Fee now')?.hint).toBe('Goes to the seat holder this term');
    expect(metric(props, 'Seat')).toEqual({ label: 'Seat', value: 'Term · 12:00:00 left', hint: 'Rent 24 USDG a day to LPs, 12 USDG paid' });
  });

  it('compares the pool price with NAV and gives the narrow add range', () => {
    const props = earnPoolOf({ ...row, navWad: 8n * 10n ** 17n }, 1_000);
    expect(detail(props, 'Pool price')).toBe('1 USDG');
    expect(detail(props, 'Value / share')).toBe('0.80 USD');
    expect(detail(props, 'Pool vs basket value')).toBe('+25.00%');
    expect(detail(props, 'Tick range (narrow add)')).toBe('-276960 to -275700');
  });

  it('says n/a when NAV is unknown', () => {
    const props = earnPoolOf({ ...row, navWad: null }, 1_000);
    expect([detail(props, 'Value / share'), detail(props, 'Pool vs basket value')]).toEqual(['n/a', 'n/a']);
  });
});
