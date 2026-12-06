import type { Capability, TxResult } from '../../../application/ports/capability';
import type { TxState, WalletState } from '../../../application/ports/wallet';
import type { SwapQuote } from '../../../application/use-cases/quoteSwap';
import type { RiskView } from '../../../application/use-cases/riskView';
import { BASKET_DECIMALS, formatAmount } from '../../../domain/amount';
import { feeText } from '../../../domain/fee';
import { reasonText, swapsOpen, type FreezeView } from '../../../domain/freeze';
import type { GradeView } from '../../../domain/grade';
import { priceToWad, vsNavBps } from '../../../domain/nav';
import type { Wad } from '../../../domain/types';
import type { QuoteRowsProps } from '../../ui/molecules/QuoteRows/QuoteRows';
import type { TxStatusProps } from '../../ui/molecules/TxStatus/TxStatus';
import { txStatusOf } from './txView';
import type { QuoteState } from '../basket/useQuote';

export type Cta = { label: string; reason: string | null; disabled: boolean };
export type Action = 'buy' | 'sell' | 'mint' | 'redeem';
export type CtaInput = {
  action: Action;
  short: string | null;
  frozen: boolean;
  capability: Capability;
  simulated: boolean;
  wallet: WalletState;
  hasQuote: boolean;
  amountValid: boolean;
  liquidityShort?: boolean;
};
export type Swapping = TxResult | 'signing' | null;

const VERB: Record<Action, string> = { buy: 'Buy', sell: 'Sell', mint: 'Mint', redeem: 'Redeem' };
const DEMO_REASON = 'Demo data · connect to the fork to do this for real';

export function ctaOf({ action, short, frozen, capability, simulated, wallet, hasQuote, amountValid, liquidityShort = false }: CtaInput): Cta {
  const verb = VERB[action];
  const blocked = (reason: string, label = verb): Cta => ({ label, reason, disabled: true });
  // the freeze banner above carries the reason and the ways out
  if (frozen) return { label: `${verb} paused`, reason: null, disabled: true };
  if (capability === 'unavailable') return blocked('Not available on this network');
  if (!simulated) {
    if (wallet.kind === 'unavailable') return blocked('No wallet found');
    if (wallet.kind === 'disconnected') return blocked('Connect your wallet in the top bar');
    if (!wallet.onForkChain) return blocked('Switch network in the top bar');
  }
  if (capability === 'preview') return blocked(simulated ? DEMO_REASON : 'Coming soon');
  if (!amountValid) return blocked('Enter an amount');
  if (short !== null) return blocked(`Not enough ${short}`);
  if (!hasQuote) return blocked(liquidityShort ? 'Try a smaller amount' : 'Waiting for a quote');
  return { label: simulated ? `Simulate ${verb.toLowerCase()}` : verb, reason: null, disabled: false };
}

export const isLiquidityShort = (state: QuoteState): boolean => state.status === 'ready' && state.quote.status === 'blocked' && state.quote.reason === 'liquidity';

export function quoteNoteOf(amountIn: bigint | null, state: QuoteState): string {
  if (amountIn === null || amountIn === 0n) return 'Enter an amount to see a quote';
  if (state.status === 'error') return 'The quote could not be loaded. Try again.';
  return isLiquidityShort(state) ? 'Not enough pool liquidity for this size. Try a smaller amount.' : 'Fetching a quote';
}

// the ?side= deep link: only an exact "sell" opens on Sell
export const sideOf = (param: string | string[] | undefined): 'buy' | 'sell' => (param === 'sell' ? 'sell' : 'buy');

// Half / Max write the exact share of the balance back into the input, so no grouping commas
export const fillOf = (balance: bigint, divisor: 1n | 2n, decimals: number): string => formatAmount(balance / divisor, decimals, decimals).replaceAll(',', '');

export const isFrozen = (freeze: FreezeView): boolean => !swapsOpen(freeze);

// a poke reopens swaps when the pause is the grade itself: never graded, stale, or cleared conditions
export const refreshable = (risk: RiskView): boolean => risk.freeze.state === 'cleared' || risk.gradeStale;

export function freezeReasonOf(freeze: FreezeView): string | undefined {
  if (freeze.state === 'frozen' || freeze.state === 'freezing') {
    const first = freeze.conditions[0];
    return first && reasonText(first)[0];
  }
  return freeze.state === 'cleared' ? reasonText({ code: freeze.cause })[0] : undefined;
}

export function quoteRowsOf(quote: Extract<SwapQuote, { status: 'ok' }>, minOut: bigint, grade: GradeView): QuoteRowsProps {
  const { tokenOut } = quote.quote;
  const impact = `${(Number(quote.impactBps) / 100).toFixed(2)}%${quote.thinLiquidity ? ' · thin liquidity' : ''}`;
  return {
    receive: `${formatAmount(quote.quote.amountOut, tokenOut.decimals)} ${tokenOut.symbol}`,
    fee: {
      letter: grade.kind === 'graded' ? grade.letter : null,
      percent: feeText(quote.feePips),
      amount: `${formatAmount(quote.feeAmount, quote.feeToken.decimals)} ${quote.feeToken.symbol}`,
      recipient: quote.feeTo,
    },
    priceImpact: impact,
    minReceived: `${formatAmount(minOut, tokenOut.decimals)} ${tokenOut.symbol}`,
  };
}

// the receive line's "+0.4% vs NAV": USDG is the pay side on a buy and the receive side on a sell
export function vsNavOf({ quote }: Extract<SwapQuote, { status: 'ok' }>, side: 'buy' | 'sell', navWad: Wad | null): string | null {
  const [usd, shares] = side === 'buy' ? [quote.tokenIn, quote.tokenOut] : [quote.tokenOut, quote.tokenIn];
  const [usdAmount, shareAmount] = side === 'buy' ? [quote.amountIn, quote.amountOut] : [quote.amountOut, quote.amountIn];
  const bps = vsNavBps(priceToWad(usdAmount, usd.decimals), priceToWad(shareAmount, shares.decimals), navWad);
  if (bps === null) return null;
  const pct = Math.round(bps / 10) / 10;
  return `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct).toFixed(1)}% vs value / share`;
}

export function swapStatusOf(swapping: Swapping): TxStatusProps | null {
  if (swapping === null) return null;
  if (swapping === 'signing') return txStatusOf({ kind: 'signing' });
  switch (swapping.kind) {
    case 'unavailable':
      return txStatusOf({ kind: 'reverted', reason: 'Trading is not available yet' });
    case 'simulated':
      return { icon: 'check', text: 'Simulated, no funds moved', tone: 'neutral' };
    case 'sent':
      return txStatusOf({ kind: 'pending', hash: swapping.hash });
    case 'rejected':
      return txStatusOf({ kind: 'reverted', reason: swapping.error.kind === 'reverted' ? swapping.error.reason : swapping.error.kind === 'invalid' ? swapping.error.detail : 'The network could not be reached' });
  }
}

export function submitStatusOf(swapping: Swapping, progress: TxState): TxStatusProps | null {
  if (swapping !== null && swapping !== 'signing' && swapping.kind !== 'sent') return swapStatusOf(swapping);
  return progress.kind === 'idle' ? swapStatusOf(swapping) : txStatusOf(progress);
}

export type HeldInput = { side: 'buy' | 'sell'; balance: bigint; simulated: boolean; amountIn: bigint; amountOut: bigint; symbol: string };

// shortcut: a demo trade moves nothing, so the fill is applied to the fixed demo book; Portfolio keeps showing the book until demo state persists trades
export function heldTextOf({ side, balance, simulated, amountIn, amountOut, symbol }: HeldInput): string {
  const held = !simulated ? balance : side === 'buy' ? balance + amountOut : balance > amountIn ? balance - amountIn : 0n;
  return `You hold ${formatAmount(held, BASKET_DECIMALS)} ${symbol}`;
}
