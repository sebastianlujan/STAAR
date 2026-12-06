import type { EarnRow } from '../../../application/use-cases/listEarn';
import type { MarketRow } from '../../../application/use-cases/listMarkets';
import { feeText } from '../../../domain/fee';
import type { Wad } from '../../../domain/types';
import { formatUsd } from '../../format';
import type { StatTileProps } from '../../ui/molecules/StatTile/StatTile';

// pools quote in a dollar stable, so quote units scale straight to a USD wad
const usdWad = (amount: bigint, decimals: number): Wad => amount * 10n ** BigInt(18 - decimals);

function feeRange(fees: readonly number[]): string {
  if (fees.length === 0) return 'n/a';
  const [low, high] = [Math.min(...fees), Math.max(...fees)];
  return low === high ? feeText(low) : `${feeText(low)} to ${feeText(high)}`;
}

export function kpiTilesOf(markets: readonly MarketRow[], earn: readonly EarnRow[]): StatTileProps[] {
  const fees = markets.flatMap((row) => (row.kind === 'basket' ? [row.feePips] : []));
  const liquidity = earn.reduce((sum, row) => sum + usdWad(row.tvl, row.quoteDecimals), 0n);
  const held = earn.filter((row) => row.rent !== null);
  const rent = held.reduce((sum, row) => sum + usdWad(row.rent?.perDay ?? 0n, row.quoteDecimals), 0n);
  return [
    { label: 'Baskets', value: String(markets.length) },
    { label: 'In-range liquidity', value: `≈ ${formatUsd(liquidity)}`, hint: 'Estimate, all pools' },
    { label: 'Fee range now', value: feeRange(fees) },
    { label: 'Seat rent this term', value: formatUsd(rent), hint: `${held.length} of ${earn.length} seats held` },
    { label: 'Volume and fees paid', value: 'Planned', hint: 'Needs an indexer' },
  ];
}
