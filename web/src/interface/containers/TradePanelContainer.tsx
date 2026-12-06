'use client';

import { useState } from 'react';
import type { RiskView } from '../../application/use-cases/riskView';
import type { Address, Wad } from '../../domain/types';
import { RangeTabs } from '../ui/molecules/RangeTabs';
import { TradeCard, type TradeSide } from '../ui/organisms/TradeCard';
import { MintRedeemContainer } from './MintRedeemContainer';
import { ShortPreviewContainer } from './ShortPreviewContainer';
import { TradeTicketContainer } from './TradeTicketContainer';
import { isFrozen } from './ticketView';

// one control for the trader's intent: Buy and Sell are the long ticket, Short its own body
const INTENTS = ['Buy', 'Sell', 'Short'] as const;
type Intent = (typeof INTENTS)[number];
const KINDS = ['Mint', 'Redeem'] as const;
type Kind = (typeof KINDS)[number];

const intentOf = (side: TradeSide): Intent => (side === 'buy' ? 'Buy' : 'Sell');

export type TradePanelContainerProps = { address: Address; symbol: string; navWad: Wad | null; risk: RiskView; side?: TradeSide };

export function TradePanelContainer({ address, symbol, navWad, risk, side: initial }: TradePanelContainerProps) {
  const [intent, setIntent] = useState<Intent>(intentOf(initial ?? 'buy'));
  // null is the Buy / Sell mode; a kind is the in-kind mode
  const [kind, setKind] = useState<Kind | null>(null);
  // a ?side= deep link (Portfolio Sell, Buy more) lands on the open phone sheet
  const [open, setOpen] = useState(initial !== undefined);
  // Short has no in-kind mode or frozen state (none describes a short yet)
  const short = intent === 'Short';
  const side: TradeSide = intent === 'Sell' ? 'sell' : 'buy';
  return (
    <TradeCard
      label={short ? `Short ${symbol}` : `${kind ?? intent} ${symbol}`}
      tabs={
        kind === null ? (
          <RangeTabs ranges={INTENTS} active={intent} onSelect={setIntent} label="Trade side" />
        ) : (
          <RangeTabs ranges={KINDS} active={kind} onSelect={setKind} label="In-kind side" />
        )
      }
      footer={
        short ? null : (
          <button type="button" onClick={() => setKind(kind === null ? 'Mint' : null)}>
            {kind === null ? (
              <>
                Trade in kind (mint / redeem) <span>Advanced</span>
              </>
            ) : (
              'Back to Buy / Sell'
            )}
          </button>
        )
      }
      frozen={!short && kind === null && isFrozen(risk.freeze)}
      open={open}
      onOpen={(next) => {
        setKind(null);
        setIntent(intentOf(next));
        setOpen(true);
      }}
      onClose={() => setOpen(false)}
    >
      {short ? (
        <ShortPreviewContainer address={address} symbol={symbol} />
      ) : kind === null ? (
        <TradeTicketContainer key={side} side={side} address={address} symbol={symbol} navWad={navWad} risk={risk} onInKind={() => setKind(side === 'buy' ? 'Mint' : 'Redeem')} />
      ) : (
        <MintRedeemContainer key={kind} mode={kind === 'Mint' ? 'mint' : 'redeem'} address={address} symbol={symbol} />
      )}
    </TradeCard>
  );
}
