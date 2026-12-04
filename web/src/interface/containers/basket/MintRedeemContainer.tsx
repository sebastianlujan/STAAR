'use client';

import { useState } from 'react';
import { BASKET_DECIMALS, formatAmount, parseAmount } from '../../../domain/amount';
import { legAmounts } from '../../../domain/mint';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { TradeTicket } from '../../ui/organisms/basket/TradeTicket/TradeTicket';
import { ctaOf } from '../shared/ticketView';
import { useBasketLegs } from './useBasketLegs';
import { useHoldings } from './useHoldings';
import { useSubmit } from './useSubmit';
import { gateStateOf } from '../shared/gateState';
import { useWalletState } from '../shared/useWalletState';

export type MintRedeemContainerProps = { mode: 'mint' | 'redeem'; address: Address; symbol: string };

export function MintRedeemContainer({ mode, address, symbol }: MintRedeemContainerProps) {
  const services = useServices();
  const ready = services.status === 'ready' ? services.services : null;
  const [amount, setAmount] = useState('1');
  const submit = useSubmit();
  const wallet = useWalletState();
  const holdings = useHoldings(address, wallet, submit.settled);
  const legs = useBasketLegs(address);
  if (ready === null) return null;
  const shares = parseAmount(amount, BASKET_DECIMALS);
  const amounts = legs !== null && shares !== null && shares > 0n ? legAmounts(legs, shares, mode) : null;
  const capability = ready.ports.trade.capability('mintRedeem');
  const cta = ctaOf({
    action: mode,
    short: mode === 'redeem' && holdings !== null && shares !== null && shares > holdings ? symbol : null,
    frozen: false,
    capability,
    simulated: ready.source.kind === 'demo',
    wallet,
    hasQuote: amounts !== null,
    amountValid: shares !== null && shares > 0n,
  });
  const send = () => {
    if (shares === null) return;
    const { mint, redeem } = ready.ports.trade;
    submit.run((onState) => (mode === 'mint' ? mint(address, shares, onState) : redeem(address, shares, onState)));
  };

  return (
    <TradeTicket
      title={`${mode === 'mint' ? 'Mint' : 'Redeem'} ${symbol}`}
      label={mode === 'mint' ? 'Shares to mint' : 'Shares to redeem'}
      payToken={symbol}
      balance={holdings === null ? undefined : `Balance ${formatAmount(holdings, BASKET_DECIMALS)}`}
      amount={amount}
      onAmount={(value) => {
        submit.reset();
        setAmount(value);
      }}
      rows={null}
      listing={amounts && [...amounts.map(({ token, amount: leg }): [string, string] => [mode === 'mint' ? `${token.symbol} you deposit` : `${token.symbol} you receive`, formatAmount(leg, token.decimals)]), ['Priced', 'In kind, at NAV']]}
      quoteNote={legs === null ? 'Loading the basket legs' : 'Enter a share amount to see the legs'}
      frozen={null}
      pending={null}
      capability={gateStateOf(capability, wallet, ready.source)}
      cta={{ ...cta, busy: submit.busy, onClick: send }}
      status={submit.status}
    />
  );
}
