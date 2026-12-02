'use client';

import { useState } from 'react';
import type { RiskView } from '../../application/use-cases/riskView';
import type { Address } from '../../domain/types';
import { RangeTabs } from '../ui/molecules/RangeTabs';
import { TicketShell } from '../ui/organisms/TicketShell';
import { LongTicketContainer } from './LongTicketContainer';
import { isFrozen } from './ticketView';

export type TradePanelContainerProps = { address: Address; symbol: string; risk: RiskView };

export function TradePanelContainer({ address, symbol, risk }: TradePanelContainerProps) {
  const [open, setOpen] = useState(false);
  return (
    <TicketShell
      side="long"
      label={`Long ${symbol}`}
      tabs={<RangeTabs ranges={['Long']} active="Long" onSelect={() => undefined} label="Trade side" />}
      frozen={isFrozen(risk.freeze)}
      open={open}
      onToggle={() => setOpen((value) => !value)}
    >
      <LongTicketContainer address={address} symbol={symbol} risk={risk} />
    </TicketShell>
  );
}
