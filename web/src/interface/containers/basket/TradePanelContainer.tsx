'use client';

import { useState } from 'react';
import { formatUsd } from '../../format';
import type { RiskView } from '../../../application/use-cases/riskView';
import type { Address, Wad } from '../../../domain/types';
import { RangeTabs } from '../../ui/molecules/RangeTabs';
import { TradeCard, type TradeSide } from '../../ui/organisms/basket/TradeCard/TradeCard';
import { MintRedeemContainer, type InKindMode } from './MintRedeemContainer';
import { TradeTicketContainer } from './TradeTicketContainer';
import { isFrozen } from '../shared/ticketView';

const SIDES = ['Buy', 'Sell'] as const;

export type TradePanelContainerProps = { address: Address; symbol: string; navWad: Wad | null; risk: RiskView; side?: TradeSide };

export function TradePanelContainer({ address, symbol, navWad, risk, side: initial }: TradePanelContainerProps) {
  const [side, setSide] = useState<TradeSide>(initial ?? 'buy');
  // null while the in-kind dialog is closed
  const [kind, setKind] = useState<InKindMode | null>(null);
  // a ?side= deep link (Portfolio Sell, Buy more) lands on the open phone sheet
  const [open, setOpen] = useState(initial !== undefined);
  return (
    <>
      <TradeCard
        label={`Trade ${symbol}`}
        price={{ label: `${symbol} value`, value: formatUsd(navWad) }}
        tabs={<RangeTabs ranges={SIDES} active={side === 'buy' ? 'Buy' : 'Sell'} onSelect={(value) => setSide(value === 'Buy' ? 'buy' : 'sell')} label="Trade direction" />}
        difficulty={<span>USDG</span>}
        footer={
          <>
            <button type="button" onClick={() => setKind('mint')}>
              Mint / redeem with assets
              <span aria-hidden="true">→</span>
            </button>
            <p>Create or redeem shares using the underlying tokens.</p>
          </>
        }
        frozen={isFrozen(risk.freeze)}
        open={open}
        onOpen={(next) => {
          setSide(next);
          setOpen(true);
        }}
        onClose={() => setOpen(false)}
      >
        <TradeTicketContainer key={side} side={side} address={address} symbol={symbol} navWad={navWad} risk={risk} onInKind={() => setKind('redeem')} />
      </TradeCard>
      <MintRedeemContainer open={kind !== null} mode={kind ?? 'mint'} onMode={setKind} onClose={() => setKind(null)} address={address} symbol={symbol} navWad={navWad} />
    </>
  );
}
