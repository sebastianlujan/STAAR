import { feeCurrencyOf, feeOn, feeRecipientOf, lpFeeOf, type FeeRecipient } from '../../domain/fee';
import { swapsOpen } from '../../domain/freeze';
import { impactBps, isThinLiquidity } from '../../domain/swap';
import type { Pips, TokenRef } from '../../domain/types';
import type { Ports } from '../ports/ports';
import type { PoolQuote, SwapRequest } from '../ports/trade';
import { riskViewOf } from './riskView';

export type SwapQuote =
  | { status: 'blocked'; reason: 'frozen' }
  | {
      status: 'ok';
      quote: PoolQuote;
      feePips: Pips;
      lpFeePips: Pips;
      feeTo: FeeRecipient;
      feeAmount: bigint;
      feeToken: TokenRef;
      impactBps: bigint;
      thinLiquidity: boolean;
    };

export async function quoteSwap({ risk, seat, trade }: Pick<Ports, 'risk' | 'seat' | 'trade'>, request: SwapRequest): Promise<SwapQuote> {
  const [snapshot, seatSnapshot] = await Promise.all([risk.readRisk(request.basket), seat.readSeat(request.basket)]);
  const view = riskViewOf(snapshot);
  if (!swapsOpen(view.freeze)) return { status: 'blocked', reason: 'frozen' };
  const quote = await trade.quote(request);
  const feeTo = feeRecipientOf(seatSnapshot.manager);
  const seated = feeTo === 'seatHolder';
  const onInput = feeCurrencyOf(seated) === 'input';
  return {
    status: 'ok',
    quote,
    feePips: view.feePips,
    lpFeePips: lpFeeOf(view.feePips, seated),
    feeTo,
    feeAmount: feeOn(onInput ? quote.amountIn : quote.amountOut, view.feePips),
    feeToken: onInput ? quote.tokenIn : quote.tokenOut,
    impactBps: impactBps(quote.amountOut, quote.spotAmountOut),
    thinLiquidity: isThinLiquidity(quote.amountOut, quote.spotAmountOut),
  };
}
