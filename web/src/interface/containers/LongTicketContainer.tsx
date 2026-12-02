'use client';

import { useEffect, useState } from 'react';
import type { WalletState } from '../../application/ports/wallet';
import type { RiskView } from '../../application/use-cases/riskView';
import { feeText } from '../../domain/fee';
import { formatRemaining } from '../format';
import { minOutOf, parseAmount } from '../../domain/amount';
import type { Address } from '../../domain/types';
import { useServices } from '../ServicesProvider';
import { LongTicket } from '../ui/organisms/LongTicket';
import { ctaOf, freezeReasonOf, isFrozen, quoteRowsOf, swapStatusOf, type Swapping } from './ticketView';
import { useQuote } from './useQuote';

const PAY_DECIMALS = 6;
const PAY_TOKEN = 'USDG';
const DISCONNECTED: WalletState = { kind: 'unavailable' };

export type LongTicketContainerProps = { address: Address; symbol: string; risk: RiskView };

export function LongTicketContainer({ address, symbol, risk }: LongTicketContainerProps) {
  const services = useServices();
  const ready = services.status === 'ready' ? services.services : null;
  const [amount, setAmount] = useState('100');
  const [open, setOpen] = useState(false);
  const [swapping, setSwapping] = useState<Swapping>(null);
  const [wallet, setWallet] = useState<WalletState>(DISCONNECTED);
  const amountIn = parseAmount(amount, PAY_DECIMALS);
  const state = useQuote(amountIn === null ? null : { basket: address, side: 'buy', amountIn });

  useEffect(() => {
    if (ready === null) return undefined;
    setWallet(ready.wallet.state());
    return ready.wallet.watch(setWallet);
  }, [ready]);

  if (ready === null) return null;
  const quote = state.status === 'ready' && state.quote.status === 'ok' ? state.quote : null;
  const minOut = quote ? minOutOf(quote.quote.amountOut) : 0n;
  const frozen = isFrozen(risk.freeze);
  const cta = ctaOf({
    frozen,
    capability: ready.ports.trade.capability('long'),
    simulated: ready.source.kind === 'demo',
    wallet,
    hasQuote: quote !== null,
    amountValid: amountIn !== null && amountIn > 0n,
  });
  const quoteNote = amountIn === null || amountIn === 0n ? 'Enter an amount to see a quote' : state.status === 'error' ? 'The quote could not be loaded. Try again.' : 'Fetching a quote';

  const submit = () => {
    if (amountIn === null) return;
    setSwapping('signing');
    ready.ports.trade.swap({ basket: address, side: 'buy', amountIn }, minOut).then(setSwapping, () => setSwapping({ kind: 'rejected', error: { kind: 'unreachable' } }));
  };

  return (
    <LongTicket
      symbol={symbol}
      payToken={PAY_TOKEN}
      amount={amount}
      onAmount={(value) => {
        setSwapping(null);
        setAmount(value);
      }}
      rows={quote && !frozen ? quoteRowsOf(quote, minOut, risk.grade) : null}
      quoteNote={frozen ? 'Quotes resume when swaps reopen' : quoteNote}
      frozen={frozen ? { reason: freezeReasonOf(risk.freeze) } : null}
      pending={risk.pending && { letter: risk.pending.letter, percent: feeText(risk.pending.feePips), remaining: formatRemaining(risk.pending.remaining), estimate: risk.pending.estimate }}
      capability={ready.ports.trade.capability('long')}
      cta={{ ...cta, busy: swapping === 'signing', onClick: submit }}
      status={swapStatusOf(swapping)}
      open={open}
      onToggle={() => setOpen((value) => !value)}
    />
  );
}
