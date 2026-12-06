'use client';

import { useState } from 'react';
import { BASKET_DECIMALS, formatAmount, parseAmount } from '../../../domain/amount';
import { legAmounts } from '../../../domain/mint';
import type { Address, Wad } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { DialogActions, DialogHead, DialogNote, InKindForm, TradeTicketDialog, TxOutcome } from '../../ui/organisms/shared/TradeTicketDialog/TradeTicketDialog';
import { ctaOf, heldTextOf } from '../shared/ticketView';
import { phaseOf } from './TradeTicketContainer';
import { useBasketLegs } from './useBasketLegs';
import { useHoldings } from '../shared/useHoldings';
import { useSubmit } from './useSubmit';
import { useWalletState } from '../shared/useWalletState';

export type InKindMode = 'mint' | 'redeem';
export type MintRedeemContainerProps = { open: boolean; mode: InKindMode; onMode: (mode: InKindMode) => void; onClose: () => void; address: Address; symbol: string; navWad: Wad | null };

const ONE = 10n ** 18n;
const qty = (amount: bigint, decimals: number) => formatAmount(amount, decimals, 8);

// the ticket's "Mint / redeem with assets" dialog: exact per-leg quantities, a review step, then the real mint or redeem
export function MintRedeemContainer({ open, mode, onMode, onClose, address, symbol, navWad }: MintRedeemContainerProps) {
  const services = useServices();
  const ready = services.status === 'ready' ? services.services : null;
  const [amount, setAmount] = useState('1');
  const [reviewing, setReviewing] = useState(false);
  const submit = useSubmit();
  const wallet = useWalletState();
  const holdings = useHoldings(address, wallet, submit.settled);
  const legs = useBasketLegs(address);
  if (ready === null) return null;
  const shares = parseAmount(amount, BASKET_DECIMALS);
  const valid = shares !== null && shares > 0n && shares <= 10n ** 27n;
  const amounts = legs !== null && valid ? legAmounts(legs, shares, mode) : null;
  const perShare = legs !== null ? legAmounts(legs, ONE, mode) : null;
  const simulated = ready.source.kind === 'demo';
  const cta = ctaOf({
    action: mode,
    short: mode === 'redeem' && holdings !== null && shares !== null && shares > holdings ? symbol : null,
    frozen: false,
    capability: ready.ports.trade.capability('mintRedeem'),
    simulated,
    wallet,
    hasQuote: amounts !== null,
    amountValid: valid,
  });
  const verb = mode === 'mint' ? 'Mint' : 'Redeem';
  const send = () => {
    if (shares === null) return;
    const { mint, redeem } = ready.ports.trade;
    submit.run((onState) => (mode === 'mint' ? mint(address, shares, onState) : redeem(address, shares, onState)));
  };
  const close = () => {
    setReviewing(false);
    if (!submit.busy) submit.reset();
    onClose();
  };
  const phase = phaseOf(submit);
  const held = holdings !== null && submit.done && shares !== null ? heldTextOf({ side: mode === 'mint' ? 'buy' : 'sell', balance: holdings, simulated, amountIn: shares, amountOut: shares, symbol }) : null;

  return (
    <TradeTicketDialog open={open} label="Create or redeem shares" onClose={close} variant="kind">
      {phase.kind !== 'review' ? (
        <TxOutcome phase={phase.kind === 'success' ? { kind: 'success', text: held && `${held}.` } : phase} successTitle={mode === 'mint' ? 'Shares minted' : 'Shares redeemed'} simulated={simulated} onBack={submit.reset} onClose={close} />
      ) : reviewing && amounts !== null ? (
        <>
          <DialogHead mark={simulated ? 'PREVIEW · NO ASSETS MOVED' : 'REVIEW'} title={`${verb} ${amount} ${symbol}`} closeLabel="Close review" onClose={close} />
          <DialogNote>
            {mode === 'mint' ? 'Supply' : 'Receive'} {amounts.map(({ token, amount: leg }) => `${qty(leg, token.decimals)} ${token.symbol}`).join(', ')}.
          </DialogNote>
          <DialogNote>
            {simulated ? 'These are illustrative fixed-unit requirements. This preview does not check token balances, sign approvals or change your portfolio.' : `These are the basket's exact fixed-unit quantities. Your wallet ${mode === 'mint' ? 'approves each asset, then mints' : 'signs the redemption'}.`}
          </DialogNote>
          <DialogActions back={{ label: 'Back to quantities', onClick: () => setReviewing(false) }} next={{ label: simulated ? 'Close preview' : `Confirm ${mode}`, disabled: !simulated && cta.disabled, onClick: simulated ? close : send }} />
        </>
      ) : (
        <InKindForm
          simulated={simulated}
          symbol={symbol}
          mode={mode}
          onMode={(next) => {
            submit.reset();
            onMode(next);
          }}
          shares={amount}
          onShares={(value) => {
            submit.reset();
            setAmount(value);
          }}
          legs={
            amounts && perShare
              ? amounts.map(({ token, amount: leg }, index) => ({ symbol: token.symbol, perShare: qty(perShare[index]?.amount ?? 0n, token.decimals), amount: qty(leg, token.decimals) }))
              : null
          }
          invalid={!valid}
          value={navWad !== null && valid ? `$${formatAmount((shares * navWad) / ONE, 18, 2)}` : null}
          reason={simulated || !valid ? null : cta.reason}
          disabled={simulated ? !valid || amounts === null : cta.disabled}
          onReview={() => setReviewing(true)}
          onClose={close}
        />
      )}
    </TradeTicketDialog>
  );
}
