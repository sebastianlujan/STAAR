import type { Address } from '../../domain/types';
import type { Ports } from '../ports/ports';
import type { ShortQuote } from '../ports/shortMarket';

export type ShortQuoteResult = { status: 'unavailable' } | { status: 'ok'; quote: ShortQuote };

export async function quoteShort({ shortMarket }: Pick<Ports, 'shortMarket'>, basket: Address, collateral: bigint, size: bigint): Promise<ShortQuoteResult> {
  if (shortMarket.capability('short') === 'unavailable') return { status: 'unavailable' };
  return { status: 'ok', quote: await shortMarket.quoteOpen(basket, collateral, size) };
}
