'use client';

import { useState } from 'react';
import type { RiskView } from '../../application/use-cases/riskView';
import type { Address, Wad } from '../../domain/types';
import { Difficulty } from '../ui/atoms/Difficulty';
import { RangeTabs } from '../ui/molecules/RangeTabs';
import { TradeCard, type TradeSide } from '../ui/organisms/TradeCard';
import { MintRedeemContainer } from './MintRedeemContainer';
import { ShortPreviewContainer } from './ShortPreviewContainer';
import { TradeTicketContainer } from './TradeTicketContainer';
import { isFrozen } from './ticketView';

const POSITIONS = ['Long', 'Short'] as const;
type Position = (typeof POSITIONS)[number];
const SIDES = ['Buy', 'Sell'] as const;
const KINDS = ['Mint', 'Redeem'] as const;
type Kind = (typeof KINDS)[number];

export type TradePanelContainerProps = { address: Address; symbol: string; navWad: Wad | null; risk: RiskView; side?: TradeSide };

export function TradePanelContainer({ address, symbol, navWad, risk, side: initial }: TradePanelContainerProps) {
  const [position, setPosition] = useState<Position>('Long');
  const [side, setSide] = useState<TradeSide>(initial ?? 'buy');
  // null is the Buy / Sell mode; a kind is the in-kind mode
  const [kind, setKind] = useState<Kind | null>(null);
  // a ?side= deep link (Portfolio Sell, Buy more) lands on the open phone sheet
  const [open, setOpen] = useState(initial !== undefined);
  // Short has no in-kind mode, frozen state or Difficulty level (none describes a short yet)
  const long = position === 'Long';
  const verb = side === 'buy' ? 'Buy' : 'Sell';
  return (
    <TradeCard
      label={long ? `${kind ?? verb} ${symbol}` : `Short ${symbol}`}
      tabs={
        <>
          <RangeTabs ranges={POSITIONS} active={position} onSelect={setPosition} label="Position" />
          {!long ? null : kind === null ? (
            <RangeTabs ranges={SIDES} active={verb} onSelect={(value) => setSide(value === 'Buy' ? 'buy' : 'sell')} label="Trade side" />
          ) : (
            <RangeTabs ranges={KINDS} active={kind} onSelect={setKind} label="In-kind side" />
          )}
        </>
      }
      difficulty={long ? <Difficulty action={kind === null ? 'trade' : 'inKind'} /> : null}
      footer={
        long ? (
          <button type="button" onClick={() => setKind(kind === null ? 'Mint' : null)}>
            {kind === null ? 'Trade in kind (mint / redeem)' : 'Back to Buy / Sell'}
            {kind === null ? <Difficulty action="inKind" /> : null}
          </button>
        ) : null
      }
      frozen={long && kind === null && isFrozen(risk.freeze)}
      open={open}
      onOpen={(next) => {
        setPosition('Long');
        setKind(null);
        setSide(next);
        setOpen(true);
      }}
      onClose={() => setOpen(false)}
    >
      {!long ? (
        <ShortPreviewContainer address={address} symbol={symbol} />
      ) : kind === null ? (
        <TradeTicketContainer key={side} side={side} address={address} symbol={symbol} navWad={navWad} risk={risk} onInKind={() => setKind(side === 'buy' ? 'Mint' : 'Redeem')} />
      ) : (
        <MintRedeemContainer key={kind} mode={kind === 'Mint' ? 'mint' : 'redeem'} address={address} symbol={symbol} />
      )}
    </TradeCard>
  );
}
