'use client';

import { useState } from 'react';
import type { RiskView } from '../../../application/use-cases/riskView';
import { feeText } from '../../../domain/fee';
import { formatRemaining } from '../../format';
import { BASKET_DECIMALS, SLIPPAGE_BPS, formatAmount, parseAmount } from '../../../domain/amount';
import { minOutOf } from '../../../domain/pool';
import type { Address, Wad } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { WalletHelp } from '../../ui/organisms/shared/WalletHelp/WalletHelp';
import { TradeTicket } from '../../ui/organisms/basket/TradeTicket/TradeTicket';
import { TradeReview, TradeTicketDialog, TxOutcome, type TxPhase } from '../../ui/organisms/shared/TradeTicketDialog/TradeTicketDialog';
import { ctaOf, fillOf, freezeReasonOf, heldTextOf, isFrozen, isLiquidityShort, quoteNoteOf, quoteRowsOf, refreshable, vsNavOf } from '../shared/ticketView';
import { viewerOf } from '../shared/portfolioView';
import { useBalance, useUsdg } from '../shared/useHoldings';
import { useQuote } from '../shared/useQuote';
import { useSubmit, type Submit } from './useSubmit';
import { gateStateOf } from '../shared/gateState';
import { useWalletState } from '../shared/useWalletState';

const USDG_DECIMALS = 6;

// which step of the review dialog a submit is in: the wallet prompt and a sent tx are pending, a confirmed or simulated write is done
export function phaseOf(submit: Submit): TxPhase {
  if (submit.done) return { kind: 'success', text: null };
  if (submit.busy) return { kind: 'pending', text: 'Confirm in your wallet.' };
  if (submit.status?.tone === 'bad') return { kind: 'error', text: submit.status.text };
  return submit.status ? { kind: 'pending', text: submit.status.text } : { kind: 'review' };
}

export type TradeTicketContainerProps = { side: 'buy' | 'sell'; address: Address; symbol: string; navWad: Wad | null; risk: RiskView; onInKind: () => void };

export function TradeTicketContainer({ side, address, symbol, navWad, risk, onInKind }: TradeTicketContainerProps) {
  const services = useServices();
  const ready = services.status === 'ready' ? services.services : null;
  const [amount, setAmount] = useState(side === 'buy' ? '1000' : '1');
  const [walletHelp, setWalletHelp] = useState(false);
  const [reviewing, setReviewing] = useState(false);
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
  const close = () => {
    setReviewing(false);
    if (!submit.busy) submit.reset();
  };
  const rows = quote && !frozen ? { ...quoteRowsOf(quote, minOut, risk.grade), vsNav: vsNavOf(quote, side, navWad) } : null;
  const phase = phaseOf(submit);
  const simulated = ready.source.kind === 'demo';
  const needsWallet = ready.source.kind === 'fork' && (wallet.kind !== 'connected' || !wallet.onForkChain);
  const connect = () => {
    if (wallet.kind === 'unavailable') setWalletHelp(true);
    else if (wallet.kind === 'connected') void ready.wallet.switchToFork().catch(() => undefined);
    else void ready.wallet.connect().catch(() => undefined);
  };
  const result = held !== null && amountIn !== null ? heldTextOf({ side, balance: held, simulated, amountIn, amountOut: quote?.quote.amountOut ?? 0n, symbol }) : null;

  return (
    <>
    <TradeTicket
      title={`${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`}
      payToken={payToken}
      label={side === 'buy' ? 'You pay' : 'You sell'}
      balance={holdings !== null ? `Available ${formatAmount(holdings, decimals)}` : undefined}
      amount={amount}
      onAmount={change}
      fill={holdings !== null && holdings > 0n ? { half: () => change(fillOf(holdings, 2n, decimals)), max: () => change(fillOf(holdings, 1n, decimals)) } : null}
      rows={rows}
      feePercent={feeText(risk.feePips)}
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
      cta={{ ...cta, label: frozen ? 'Trading paused' : needsWallet ? 'Connect to continue' : `Review ${side}`, reason: needsWallet ? 'Review a quote before connecting an account.' : cta.reason, disabled: frozen || (needsWallet ? amountIn === null || amountIn === 0n : cta.disabled), busy: submit.busy, onClick: needsWallet ? connect : () => setReviewing(true) }}
      status={reviewing ? null : submit.status}
    />
    <WalletHelp open={walletHelp} onClose={() => setWalletHelp(false)} />
    <TradeTicketDialog open={reviewing} label={`Review ${side} ${symbol}`} onClose={close}>
      {phase.kind === 'review' ? (
        <TradeReview
          mark={simulated ? 'SIMULATION · REVIEW' : 'REVIEW'}
          title={`Review ${side} ${symbol}`}
          payLabel={side === 'buy' ? 'You pay' : 'You sell'}
          pay={`${amount} ${payToken}`}
          receive={rows?.receive ?? '—'}
          lines={[
            ['Swap fee', rows?.fee.amount ?? '—'],
            ['Minimum received', rows?.minReceived ?? '—'],
            ['Network cost', simulated ? 'Not simulated' : 'Paid in ETH by your wallet'],
          ]}
          note={simulated ? 'This updates example balances in your browser. It does not sign or send a blockchain transaction.' : 'Your wallet asks you to approve and sign. The trade reverts rather than fill below the minimum received.'}
          reason={cta.reason}
          confirm={{ label: simulated ? 'Confirm simulation' : `Confirm ${side}`, disabled: cta.disabled || rows === null, onClick: send }}
          onClose={close}
        />
      ) : (
        <TxOutcome phase={phase.kind === 'success' ? { kind: 'success', text: result && `${result}.` } : phase} successTitle={side === 'buy' ? 'Added to your portfolio' : 'Updated your portfolio'} simulated={simulated} onBack={submit.reset} onClose={close} />
      )}
    </TradeTicketDialog>
    </>
  );
}
