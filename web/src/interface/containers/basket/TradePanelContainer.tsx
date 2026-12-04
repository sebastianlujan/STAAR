'use client';

import { useState } from 'react';
import type { RiskView } from '../../../application/use-cases/riskView';
import type { Address } from '../../../domain/types';
import { RangeTabs } from '../../ui/molecules/RangeTabs/RangeTabs';
import { TicketShell } from '../../ui/organisms/basket/TicketShell/TicketShell';
import { MintRedeemContainer } from './MintRedeemContainer';
import { TradeTicketContainer } from './TradeTicketContainer';
import { isFrozen } from '../shared/ticketView';

const TABS = ['Buy', 'Sell', 'Mint', 'Redeem'] as const;
type Tab = (typeof TABS)[number];

export type TradePanelContainerProps = { address: Address; symbol: string; risk: RiskView };

export function TradePanelContainer({ address, symbol, risk }: TradePanelContainerProps) {
  const [tab, setTab] = useState<Tab>('Buy');
  const [open, setOpen] = useState(false);
  return (
    <TicketShell
      tone="ice"
      label={`${tab} ${symbol}`}
      tabs={<RangeTabs ranges={TABS} active={tab} onSelect={setTab} label="Trade side" />}
      frozen={isFrozen(risk.freeze) && (tab === 'Buy' || tab === 'Sell')}
      open={open}
      onToggle={() => setOpen((value) => !value)}
    >
      {tab === 'Mint' || tab === 'Redeem' ? (
        <MintRedeemContainer key={tab} mode={tab === 'Mint' ? 'mint' : 'redeem'} address={address} symbol={symbol} />
      ) : (
        <TradeTicketContainer key={tab} side={tab === 'Buy' ? 'buy' : 'sell'} address={address} symbol={symbol} risk={risk} />
      )}
    </TicketShell>
  );
}
