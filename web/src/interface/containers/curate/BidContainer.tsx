'use client';

import { useState } from 'react';
import type { CurateRow } from '../../../application/use-cases/listCurate';
import { useServices } from '../../ServicesProvider';
import { BreakEven } from '../../ui/molecules/BreakEven/BreakEven';
import { BidForm } from '../../ui/organisms/curate/BidForm/BidForm';
import { bidViewOf, breakEvenOf } from './bidView';
import { useGateOf } from '../shared/useGateOf';
import { useTxFlow } from '../shared/useTxFlow';
import styles from './BidContainer.module.css';

export function BidContainer({ row }: { row: CurateRow }) {
  const services = useServices();
  const [amount, setAmount] = useState('');
  const [percent, setPercent] = useState(100);
  const flow = useTxFlow();
  const gateOf = useGateOf();
  if (services.status !== 'ready') return null;
  const { seat } = services.services.ports;
  const view = bidViewOf(row, amount, gateOf(seat.capability('bid')));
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
