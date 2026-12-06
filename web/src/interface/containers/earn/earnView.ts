import type { EarnRow } from '../../../application/use-cases/listEarn';
import { formatAmount } from '../../../domain/amount';
import { feeText } from '../../../domain/fee';
import { rentVested } from '../../../domain/seat';
import type { Seconds } from '../../../domain/types';
import { formatClock } from '../../format';
import type { EarnPoolProps } from '../../ui/organisms/earn/EarnPool/EarnPool';

export function earnPoolOf(row: EarnRow, now: Seconds): Omit<EarnPoolProps, 'onTab' | 'children'> {
  const quote = row.pool.currencies[1];
  const usdg = (amount: bigint) => `${formatAmount(amount, quote.decimals, 2)} ${quote.symbol}`;
  const seat = row.rent
    ? { label: 'Seat', value: `Term · ${formatClock(row.rent.termEnd - now)} left`, hint: `Rent ${usdg(row.rent.perDay)} a day to LPs, ${usdg(rentVested(row.rent.perDay, row.rent.termEnd, now))} paid` }
    : { label: 'Seat', value: row.seated ? 'Term' : 'Open', hint: row.seated ? undefined : 'No rent while open' };
  return {
    symbol: row.symbol,
    href: `/app/b/${row.address}`,
    seated: row.seated,
    metrics: [
      { label: 'Fee now', value: `${row.letter ?? 'Ungraded'} · ${feeText(row.gradeFeePips)}`, hint: row.seated ? 'Goes to the seat holder this term' : 'Goes to LPs' },
      { label: 'In-range liquidity', value: `≈ ${usdg(row.tvl)}`, hint: 'Estimate at the current pool price' },
      seat,
    ],
  };
}
