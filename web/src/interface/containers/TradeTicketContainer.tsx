'use client';

import { useState } from 'react';
import type { RiskView } from '../../application/use-cases/riskView';
import { feeText } from '../../domain/fee';
import { formatRemaining } from '../format';
import { BASKET_DECIMALS, SLIPPAGE_BPS, formatAmount, parseAmount } from '../../domain/amount';
import { minOutOf } from '../../domain/pool';
import type { Address, Wad } from '../../domain/types';
import { useServices } from '../ServicesProvider';
import { TradeTicket } from '../ui/organisms/TradeTicket';
import { ctaOf, fillOf, freezeReasonOf, heldTextOf, isFrozen, isLiquidityShort, quoteNoteOf, quoteRowsOf, refreshable, vsNavOf } from './ticketView';
import { viewerOf } from './portfolioView';
import { useBalance, useUsdg } from './useHoldings';
import { useQuote } from './useQuote';
import { useSubmit } from './useSubmit';
import { gateStateOf } from './gateState';
import { useWalletState } from './useWalletState';

const USDG_DECIMALS = 6;

export type TradeTicketContainerProps = { side: 'buy' | 'sell'; address: Address; symbol: string; navWad: Wad | null; risk: RiskView; onInKind: () => void };

export function TradeTicketContainer({ side, address, symbol, navWad, risk, onInKind }: TradeTicketContainerProps) {
  const services = useServices();
  const ready = services.status === 'ready' ? services.services : null;
  const [amount, setAmount] = useState(side === 'buy' ? '100' : '0.1');
  const submit = useSubmit();
  const wallet = useWalletState();
  const usdg = useUsdg(address);
  const viewer = ready === null ? null : viewerOf(ready.source, wallet);
  const owner = viewer === null || viewer.kind === 'connect' ? null : viewer.owner;
  // the balance of the input token, USDG on a buy and the basket on a sell; the demo reads its fixed demo book
  const holdings = useBalance(side === 'buy' ? usdg : address, owner, submit.settled);
  const decimals = side === 'buy' ? USDG_DECIMALS : BASKET_DECIMALS;
  const payToken = side === 'buy' ? 'USDG' : symbol;
  const amountIn = parseAmount(amount, decimals);
  const state = useQuote(amountIn === null ? null : { basket: address, side, amountIn });
  // read once the trade settles: the fork's post-trade balance, or the demo book a simulated fill is applied to
  const held = useBalance(submit.done ? address : null, owner, submit.settled);

  if (ready === null) return null;
  const quote = state.status === 'ready' && state.quote.status === 'ok' ? state.quote : null;
  const minOut = quote ? minOutOf(quote.quote.amountOut, SLIPPAGE_BPS) : 0n;
  const frozen = isFrozen(risk.freeze);
  const cta = ctaOf({
    action: side,
    short: holdings !== null && amountIn !== null && amountIn > holdings ? payToken : null,
    frozen,
    capability: ready.ports.trade.capability('long'),
    simulated: ready.source.kind === 'demo',
    wallet,
    hasQuote: quote !== null,
    amountValid: amountIn !== null && amountIn > 0n,
    liquidityShort: isLiquidityShort(state),
  });
  const quoteNote = quoteNoteOf(amountIn, state);
  const rows = quote && !frozen ? quoteRowsOf(quote, minOut, risk.grade) : null;
  // a ready button names the outcome: what a buy receives, what a sell gives up
  const outcome = side === 'buy' ? rows && `${rows.receive} ${symbol}` : amountIn !== null && `${formatAmount(amountIn, decimals)} ${symbol}`;

  const change = (value: string) => {
    submit.reset();
    setAmount(value);
  };
  // the poke is permissionless; it reopens swaps once the grade is fresh and nothing else holds them
  const refresh = () => submit.run((onState) => ready.ports.risk.refresh(address, onState));
  // shortcut: the fork plans Approve / Permit2 / swap inside trade.swap without reporting the steps, so the card shows one CTA; expose the plan through the trade port to render a 1-2-3 stepper
  const send = () => {
    if (amountIn !== null) submit.run((onState) => ready.ports.trade.swap({ basket: address, side, amountIn }, minOut, onState));
  };

  return (
    <TradeTicket
      title={`${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`}
      payToken={payToken}
      receiveToken={side === 'buy' ? symbol : 'USDG'}
      balance={holdings !== null ? `Balance ${formatAmount(holdings, decimals)} ${payToken}` : undefined}
      amount={amount}
      onAmount={change}
      fill={holdings !== null && holdings > 0n ? { half: () => change(fillOf(holdings, 2n, decimals)), max: () => change(fillOf(holdings, 1n, decimals)) } : null}
      rows={rows && quote ? { ...rows, vsBasket: vsNavOf(quote, side, navWad) } : null}
      quoteNote={frozen ? 'Quotes resume when swaps reopen' : quoteNote}
      frozen={
        frozen
          ? {
              reason: freezeReasonOf(risk.freeze),
              refresh: refreshable(risk) ? { disabled: ready.ports.risk.capability('refresh') !== 'live', onClick: refresh } : null,
              onInKind,
            }
          : null
      }
      pending={risk.pending && { letter: risk.pending.letter, percent: feeText(risk.pending.feePips), remaining: formatRemaining(risk.pending.remaining), estimate: risk.pending.estimate }}
      capability={gateStateOf(ready.ports.trade.capability('long'), wallet, ready.source)}
      cta={{ ...cta, label: !cta.disabled && outcome ? `${cta.label} ${outcome}` : cta.label, busy: submit.busy, onClick: send }}
      status={submit.status}
      result={
        held !== null && amountIn !== null
          ? { text: heldTextOf({ side, balance: held, simulated: ready.source.kind === 'demo', amountIn, amountOut: quote?.quote.amountOut ?? 0n, symbol }), href: '/app/portfolio' }
          : null
      }
    />
  );
}
