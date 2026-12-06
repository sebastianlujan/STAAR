import type { EarnRow } from '../../../application/use-cases/listEarn';
import { formatAmount } from '../../../domain/amount';
import { basketInfoOf } from '../../../domain/basketInfo';
import { changeText, navText } from '../../../domain/display';
import { feeText } from '../../../domain/fee';
import { rangeAround } from '../../../domain/liquidity';
import { changeOf } from '../../../domain/nav';
import { spotOutOf } from '../../../domain/pool';
import { rentVested } from '../../../domain/seat';
import type { Seconds } from '../../../domain/types';
import { formatClock } from '../../format';
import type { EarnPoolProps } from '../../ui/organisms/earn/EarnPool/EarnPool';
import { RANGES } from './liquidityView';

export function earnPoolOf(row: EarnRow, now: Seconds): Omit<EarnPoolProps, 'tab' | 'onTab'> {
  const [basket, quote] = row.pool.currencies;
  const usdg = (amount: bigint) => `${formatAmount(amount, quote.decimals, 2)} ${quote.symbol}`;
  const price = spotOutOf(10n ** BigInt(basket.decimals), row.pool.sqrtPriceX96, true);
  const gap = row.navWad === null ? null : changeOf(price * 10n ** BigInt(18 - quote.decimals), row.navWad);
  const { tickLower, tickUpper } = rangeAround(row.pool.tick, row.pool.tickSpacing, RANGES[0]?.width ?? 10);
  const info = basketInfoOf(row.symbol);
  const seat = row.rent
    ? { label: 'Seat', value: `Term · ${formatClock(row.rent.termEnd - now)} left`, hint: `Rent ${usdg(row.rent.perDay)} a day to LPs, ${usdg(rentVested(row.rent.perDay, row.rent.termEnd, now))} paid` }
    : { label: 'Seat', value: row.seated ? 'Term' : 'Open', hint: row.seated ? undefined : 'No rent while open' };
  return {
    symbol: row.symbol,
    name: info?.name ?? null,
    thesis: info?.thesis ?? null,
    href: `/app/b/${row.address}`,
    seated: row.seated,
    metrics: [
      { label: 'Fee now', value: `${row.letter ?? 'Ungraded'} · ${feeText(row.gradeFeePips)}`, hint: row.seated ? 'Goes to the seat holder this term' : 'Goes to LPs' },
      { label: 'In-range liquidity', value: `≈ ${usdg(row.tvl)}`, hint: 'Estimate at the current pool price' },
      seat,
    ],
    legs: row.legs,
    details: [
      { label: 'Pool price', value: usdg(price) },
      { label: 'Value / share', value: row.navWad === null ? 'n/a' : `${navText(row.navWad)} USD` },
      { label: 'Pool vs basket value', value: gap === null ? 'n/a' : changeText(gap).text },
      { label: 'Current tick', value: String(row.pool.tick) },
      { label: 'Tick range (narrow add)', value: `${tickLower} to ${tickUpper}` },
    ],
  };
}
