import { describe, expect, it } from 'vitest';
import { listMarkets } from '../../../application/use-cases/listMarkets';
import { createFakePorts } from '../../../application/testing/fakes';
import { toTableRow } from './marketsRows';

describe('toTableRow', () => {
  it('formats a basket row and links it to its page', async () => {
    const [row] = await listMarkets(createFakePorts());
    expect(toTableRow(row!)).toMatchObject({ kind: 'basket', symbol: 'TECH', nav: '$900.00', fee: '0.031%', feeTo: 'LPs', href: `/app/b/${(row as { address: string }).address}` });
  });

  it('keeps illustrative and unreadable rows free of numbers', () => {
    expect(toTableRow({ kind: 'illustrative', symbol: 'DEFN' })).toEqual({ kind: 'illustrative', key: 'DEFN', symbol: 'DEFN' });
    expect(toTableRow({ kind: 'unreadable', address: '0x01', symbol: 'GONE' })).toEqual({ kind: 'unreadable', key: '0x01', symbol: 'GONE' });
  });
});
