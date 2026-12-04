'use client';

import { useState } from 'react';
import type { RiskView } from '../../application/use-cases/riskView';
import type { Address, Wad } from '../../domain/types';
import { Difficulty } from '../ui/atoms/Difficulty';
import { RangeTabs } from '../ui/molecules/RangeTabs';
import { TradeCard, type TradeSide } from '../ui/organisms/TradeCard';
import { MintRedeemContainer } from './MintRedeemContainer';
import { TradeTicketContainer } from './TradeTicketContainer';
import { isFrozen } from './ticketView';

const SIDES = ['Buy', 'Sell'] as const;
const KINDS = ['Mint', 'Redeem'] as const;
type Kind = (typeof KINDS)[number];

export type TradePanelContainerProps = { address: Address; symbol: string; navWad: Wad | null; risk: RiskView; side?: TradeSide };

export function TradePanelContainer({ address, symbol, navWad, risk, side: initial }: TradePanelContainerProps) {
  const [side, setSide] = useState<TradeSide>(initial ?? 'buy');
  // null is the Buy / Sell mode; a kind is the in-kind mode
  const [kind, setKind] = useState<Kind | null>(null);
  // a ?side= deep link (Portfolio Sell, Buy more) lands on the open phone sheet
  const [open, setOpen] = useState(initial !== undefined);
  const verb = side === 'buy' ? 'Buy' : 'Sell';
  return (
    <TradeCard
      label={kind === null ? `Trade ${symbol}` : `${kind} ${symbol}`}
      tabs={
        kind === null ? (
          <RangeTabs ranges={SIDES} active={verb} onSelect={(value) => setSide(value === 'Buy' ? 'buy' : 'sell')} label="Trade side" />
        ) : (
          <RangeTabs ranges={KINDS} active={kind} onSelect={setKind} label="In-kind side" />
        )
      }
      difficulty={kind === null ? <span>USDG</span> : <Difficulty action="inKind" />}
      footer={
        <>
        <button type="button" onClick={() => setKind(kind === null ? 'Mint' : null)}>
          {kind === null ? 'Mint / redeem with assets' : 'Back to Buy / Sell'}
          <span aria-hidden="true">→</span>
        </button>
        {kind === null ? <p>Create or redeem shares using the underlying tokens.</p> : null}
        </>
      }
      frozen={kind === null && isFrozen(risk.freeze)}
      open={open}
      onOpen={(next) => {
        setKind(null);
        setSide(next);
        setOpen(true);
      }}
      onClose={() => setOpen(false)}
    >
      {kind === null ? (
        <TradeTicketContainer key={side} side={side} address={address} symbol={symbol} navWad={navWad} risk={risk} onInKind={() => setKind(side === 'buy' ? 'Mint' : 'Redeem')} />
      ) : (
        <MintRedeemContainer key={kind} mode={kind === 'Mint' ? 'mint' : 'redeem'} address={address} symbol={symbol} />
      )}
    </TradeCard>
  );
}
