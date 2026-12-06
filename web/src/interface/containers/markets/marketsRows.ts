import type { MarketRow } from '../../../application/use-cases/listMarkets';
import { basketInfoOf, orderAssets } from '../../../domain/basketInfo';
import { feeText } from '../../../domain/fee';
import { formatUsd } from '../../format';
import type { MarketsTableRow } from '../../ui/organisms/markets/MarketsTable/MarketsTable';

export function toTableRow(row: MarketRow): MarketsTableRow {
  if (row.kind === 'unreadable') return { kind: 'unreadable', key: row.address, symbol: row.symbol };
  return {
    kind: 'basket',
    key: row.address,
    symbol: row.symbol,
    name: basketInfoOf(row.symbol)?.name ?? null,
    href: `/app/b/${row.address}`,
    legs: orderAssets(row.symbol, row.legs, (leg) => leg.symbol),
    nav: formatUsd(row.navWad),
    grade: row.grade,
    fee: feeText(row.feePips),
    feeTo: row.feeTo === 'lps' ? 'LPs' : 'Seat holder',
    state: row.freeze.state,
  };
}
