import type { Capability } from '../../../application/ports/capability';
import type { ShortQuote } from '../../../application/ports/shortMarket';
import { feeText } from '../../../domain/fee';
import { formatUsd } from '../../format';

export const shortRowsOf = (quote: ShortQuote): [string, string][] => [
  ['Max LTV', `${(quote.maxLtv * 100).toFixed(0)}%`],
  ['Borrow rate', `${(quote.borrowRateApr * 100).toFixed(1)}% APR`],
  ['Entry value / share', formatUsd(quote.entryNav)],
  ['Liquidation value / share', formatUsd(quote.liquidationNav)],
  ['Grade fee', feeText(quote.gradeFee)],
];

export const shortCtaOf = (capability: Capability): { label: string; disabled: boolean } =>
  capability === 'live' ? { label: 'Open short', disabled: false } : { label: 'Coming soon', disabled: true };
