'use client';

import { useState } from 'react';
import type { RiskView } from '../../../application/use-cases/riskView';
import { feeText } from '../../../domain/fee';
import { formatRemaining } from '../../format';
import { BASKET_DECIMALS, SLIPPAGE_BPS, formatAmount, parseAmount } from '../../../domain/amount';
import { minOutOf } from '../../../domain/pool';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { TradeTicket } from '../../ui/organisms/basket/TradeTicket/TradeTicket';
import { ctaOf, freezeReasonOf, isFrozen, quoteRowsOf } from '../shared/ticketView';
import { useHoldings } from './useHoldings';
import { useQuote } from './useQuote';
import { useSubmit } from './useSubmit';
import { gateStateOf } from '../shared/gateState';
import { useWalletState } from '../shared/useWalletState';

const USDG_DECIMALS = 6;

export type TradeTicketContainerProps = { side: 'buy' | 'sell'; address: Address; symbol: string; risk: RiskView };

export function TradeTicketContainer({ side, address, symbol, risk }: TradeTicketContainerProps) {
  const services = useServices();
  const ready = services.status === 'ready' ? services.services : null;
  const [amount, setAmount] = useState(side === 'buy' ? '100' : '0.1');
  const submit = useSubmit();
  const wallet = useWalletState();
  const holdings = useHoldings(address, wallet, submit.settled);
  const amountIn = parseAmount(amount, side === 'buy' ? USDG_DECIMALS : BASKET_DECIMALS);
  const state = useQuote(amountIn === null ? null : { basket: address, side, amountIn });

  if (ready === null) return null;
  const quote = state.status === 'ready' && state.quote.status === 'ok' ? state.quote : null;
  const minOut = quote ? minOutOf(quote.quote.amountOut, SLIPPAGE_BPS) : 0n;
  const frozen = isFrozen(risk.freeze);
  const cta = ctaOf({
    action: side,
    short: side === 'sell' && holdings !== null && amountIn !== null && amountIn > holdings ? symbol : null,
    frozen,
    capability: ready.ports.trade.capability('long'),
    simulated: ready.source.kind === 'demo',
    wallet,
    hasQuote: quote !== null,
    amountValid: amountIn !== null && amountIn > 0n,
  });
  const quoteNote = amountIn === null || amountIn === 0n ? 'Enter an amount to see a quote' : state.status === 'error' ? 'The quote could not be loaded. Try again.' : 'Fetching a quote';

  const send = () => {
    if (amountIn !== null) submit.run((onState) => ready.ports.trade.swap({ basket: address, side, amountIn }, minOut, onState));
  };

  return (
    <TradeTicket
      title={`${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`}
      payToken={side === 'buy' ? 'USDG' : symbol}
      balance={side === 'sell' && holdings !== null ? `Balance ${formatAmount(holdings, BASKET_DECIMALS)}` : undefined}
      amount={amount}
      onAmount={(value) => {
        submit.reset();
        setAmount(value);
      }}
      rows={quote && !frozen ? quoteRowsOf(quote, minOut, risk.grade) : null}
      quoteNote={frozen ? 'Quotes resume when swaps reopen' : quoteNote}
      frozen={frozen ? { reason: freezeReasonOf(risk.freeze) } : null}
      pending={risk.pending && { letter: risk.pending.letter, percent: feeText(risk.pending.feePips), remaining: formatRemaining(risk.pending.remaining), estimate: risk.pending.estimate }}
      capability={gateStateOf(ready.ports.trade.capability('long'), wallet, ready.source)}
      cta={{ ...cta, busy: submit.busy, onClick: send }}
      status={submit.status}
    />
  );
}
