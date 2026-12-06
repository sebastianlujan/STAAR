import type { EarnRow } from '../../application/use-cases/listEarn';
import type { MarketRow } from '../../application/use-cases/listMarkets';
import { feeText } from '../../domain/fee';
import type { Wad } from '../../domain/types';
import { wadToNumber } from '../../domain/wad';
import type { StatTileProps } from '../ui/molecules/StatTile';

// pools quote in a dollar stable, so quote units scale straight to a USD wad
const usdWad = (amount: bigint, decimals: number): Wad => amount * 10n ** BigInt(18 - decimals);

const compactUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
const wholeUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function feeRange(fees: readonly number[]): string {
  if (fees.length === 0) return 'n/a';
  const [low, high] = [Math.min(...fees), Math.max(...fees)];
  return low === high ? feeText(low) : `${feeText(low)} – ${feeText(high)}`;
}

function namesOf(symbols: readonly string[]): string | undefined {
  if (symbols.length === 0) return undefined;
  const shown = symbols.slice(0, 3).join(', ');
  return symbols.length > 3 ? `${shown} +${symbols.length - 3}` : shown;
}

// volume and fees paid need an indexer, so they are left out rather than shown as a placeholder figure
export function kpiTilesOf(markets: readonly MarketRow[], earn: readonly EarnRow[]): StatTileProps[] {
  const baskets = markets.flatMap((row) => (row.kind === 'basket' ? [row] : []));
  const liquidity = earn.reduce((sum, row) => sum + usdWad(row.tvl, row.quoteDecimals), 0n);
  const held = earn.filter((row) => row.rent !== null);
  const rent = held.reduce((sum, row) => sum + usdWad(row.rent?.perDay ?? 0n, row.quoteDecimals), 0n);
  return [
    { label: 'Baskets', value: String(markets.length), hint: namesOf(markets.map((row) => row.symbol)) },
    { label: 'Pool liquidity', value: compactUsd.format(wadToNumber(liquidity)), hint: 'Estimated, all pools' },
    { label: 'Swap fees now', value: feeRange(baskets.map((row) => row.feePips)), hint: 'Set by each risk grade' },
    { label: 'Seat rent', value: `${wholeUsd.format(wadToNumber(rent))}/day`, hint: `${held.length} of ${earn.length} seats held` },
  ];
}
