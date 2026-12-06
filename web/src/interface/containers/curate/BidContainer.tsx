'use client';

import { useState } from 'react';
import type { CurateRow } from '../../../application/use-cases/listCurate';
import { useServices } from '../../ServicesProvider';
import { BreakEven } from '../../ui/molecules/BreakEven';
import { BidForm } from '../../ui/organisms/curate/BidForm/BidForm';
import { bidViewOf, breakEvenOf, initialBidAmount } from './bidView';
import { useBalance } from '../shared/useHoldings';
import { useGateOf } from '../shared/useGateOf';
import { useTxFlow } from '../shared/useTxFlow';
import { useWalletState } from '../shared/useWalletState';
import styles from './BidContainer.module.css';

export function BidContainer({ row }: { row: CurateRow }) {
  const services = useServices();
  const [amount, setAmount] = useState(() => initialBidAmount(row));
  const [percent, setPercent] = useState(100);
  const flow = useTxFlow();
  const wallet = useWalletState();
  const balance = useBalance(row.currencies[1].address, wallet.kind === 'connected' && wallet.onForkChain ? wallet.address : null, flow.busy ? 1 : 0);
  const gateOf = useGateOf();
  if (services.status !== 'ready') return null;
  const { seat } = services.services.ports;
  const view = bidViewOf(row, amount, gateOf(seat.capability('bid')), balance);
  const bid = view.amount;
  return (
    <div className={styles.grid}>
      <BidForm
        amount={amount}
        onAmount={(value) => {
          flow.reset();
          setAmount(value);
        }}
        minimum={view.minimum}
        unit={row.currencies[1].symbol}
        preview={view.preview}
        cta={{ ...view.cta, busy: flow.busy, onClick: () => bid !== null && flow.run((onState) => seat.bid(row.address, bid, onState)) }}
        status={flow.status}
      />
      <BreakEven {...breakEvenOf(row, view.rent, percent)} onVolume={setPercent} />
    </div>
  );
}
