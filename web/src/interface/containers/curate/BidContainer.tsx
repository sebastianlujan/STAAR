'use client';

import { useState, type ReactNode } from 'react';
import type { CurateRow } from '../../../application/use-cases/listCurate';
import { formatAmount } from '../../../domain/amount';
import { useServices } from '../../ServicesProvider';
import { BreakEven } from '../../ui/molecules/BreakEven/BreakEven';
import { BidForm } from '../../ui/organisms/curate/BidForm/BidForm';
import { WalletHelp } from '../../ui/organisms/shared/WalletHelp/WalletHelp';
import { useBalance } from '../basket/useHoldings';
import { gateStateOf } from '../shared/gateState';
import { useWalletState } from '../shared/useWalletState';
import { useTxFlow } from '../shared/useTxFlow';
import { bidViewOf, breakEvenOf, initialBidAmount } from './bidView';
import styles from './BidContainer.module.css';

export function BidContainer({ row, onCancel, details }: { row: CurateRow; onCancel: () => void; details?: ReactNode }) {
  const services = useServices();
  const [amount, setAmount] = useState(() => initialBidAmount(row));
  const [percent, setPercent] = useState(100);
  const [help, setHelp] = useState(false);
  const flow = useTxFlow();
  const wallet = useWalletState();
  const owner = wallet.kind === 'connected' && wallet.onForkChain ? wallet.address : null;
  const usdg = row.currencies[1];
  const balance = useBalance(usdg.address, owner, flow.busy ? 1 : 0);
  if (services.status !== 'ready') return null;
  const ready = services.services;
  const { seat } = ready.ports;
  const gate = gateStateOf(seat.capability('bid'), wallet, ready.source);
  const view = bidViewOf(row, amount, gate, balance);
  const bid = view.amount;
  const needsWallet = ready.source.kind === 'fork' && (gate === 'connect' || gate === 'switch');
  const connect = () => {
    if (wallet.kind === 'unavailable') setHelp(true);
    else if (wallet.kind === 'connected') void ready.wallet.switchToFork().catch(() => undefined);
    else void ready.wallet.connect().catch(() => undefined);
  };
  const awaitingBalance = gate === 'live' && balance === null;
  return (
    <div className={styles.grid}>
      <BidForm
        amount={amount}
        onAmount={(value) => { flow.reset(); setAmount(value); }}
        minimum={view.minimum}
        unit={usdg.symbol}
        balance={balance === null ? null : `${formatAmount(balance, usdg.decimals, 2)} ${usdg.symbol}`}
        onCancel={onCancel}
        cta={{
          label: needsWallet ? 'Connect to continue' : 'Confirm bid',
          reason: needsWallet ? null : awaitingBalance ? 'Reading available balance.' : view.cta.reason,
          disabled: needsWallet ? false : view.cta.disabled || awaitingBalance,
          busy: flow.busy,
          onClick: needsWallet ? connect : () => bid !== null && flow.run((onState) => seat.bid(row.address, bid, onState)),
        }}
        status={flow.status}
      />
      <details className={styles.details}>
        <summary>Auction details, claims and refunds</summary>
        <p>Bids are held in escrow until settlement. Outbid amounts can be withdrawn as refunds; a bid alone grants no fee rights.</p>
        <BreakEven {...breakEvenOf(row, view.rent, percent)} onVolume={setPercent} />
        {details}
      </details>
      <WalletHelp open={help} onClose={() => setHelp(false)} />
    </div>
  );
}
