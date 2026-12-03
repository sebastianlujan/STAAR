import type { EarnRow } from '../../application/use-cases/listEarn';
import { basketInfoOf } from '../../domain/basketInfo';
import { ASSUMED_TURNOVER_PER_DAY } from '../../domain/earn';
import { formatAmount } from '../../domain/amount';
import { feeText } from '../../domain/fee';
import { rentVested } from '../../domain/seat';
import type { Seconds } from '../../domain/types';
import type { EarnPoolProps } from '../ui/organisms/EarnPool';

const percentOf = (value: number | null): string => (value === null ? 'n/a' : `${value.toFixed(2)}%`);
const usdg = (amount: bigint, decimals: number): string => `${formatAmount(amount, decimals, 2)} USDG`;

export function earnPoolOf(row: EarnRow, now: Seconds): EarnPoolProps {
  const { swap, rent } = row.apr;
  return {
    symbol: row.symbol,
    name: basketInfoOf(row.symbol)?.name ?? null,
    href: `/app/b/${row.address}`,
    tvl: usdg(row.tvl, row.quoteDecimals),
    lpFee: feeText(row.lpFeePips),
    seated: row.seated,
    apr: {
      total: percentOf(swap === null || rent === null ? null : swap + rent),
      segments: [
        { key: 'swap', label: 'Swap fees', percent: swap },
        { key: 'rent', label: 'Rent', percent: rent },
      ],
      basis: row.seated ? 'Rent is the seat bid streamed to LPs; the LP swap fee is 0 while seated.' : `Swap fees assume daily volume of ${ASSUMED_TURNOVER_PER_DAY * 100}% of TVL, which is not measured.`,
    },
    rentPaid: row.rent ? usdg(rentVested(row.rent.perDay, row.rent.termEnd, now), row.quoteDecimals) : null,
  };
}
