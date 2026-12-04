import type { MarketRow } from '../../../application/use-cases/listMarkets';
import { feeText } from '../../../domain/fee';
import { formatUsd } from '../../format';
import type { MarketsTableRow } from '../../ui/organisms/markets/MarketsTable/MarketsTable';

export function toTableRow(row: MarketRow): MarketsTableRow {
  if (row.kind === 'illustrative') return { kind: 'illustrative', key: row.symbol, symbol: row.symbol };
  if (row.kind === 'unreadable') return { kind: 'unreadable', key: row.address, symbol: row.symbol };
  return {
    kind: 'basket',
    key: row.address,
    symbol: row.symbol,
    href: `/app/b/${row.address}`,
    legs: row.legs,
    nav: formatUsd(row.navWad),
    grade: row.grade,
    fee: feeText(row.feePips),
    feeTo: row.feeTo === 'lps' ? 'LPs' : 'Seat holder',
    state: row.freeze.state,
  };
}
