'use client';

import { useState } from 'react';
import type { CurateRow } from '../../application/use-cases/listCurate';
import type { Address } from '../../domain/types';
import { useServices } from '../ServicesProvider';
import { Skeleton } from '../ui/atoms/Skeleton';
import { SeatCard } from '../ui/organisms/SeatCard';
import styles from './EarnContainer.module.css';
import { BidContainer } from './BidContainer';
import { accountOf, pickedRow, seatCardOf, seatOptionsOf } from './curateView';
import { useCurate, useSeatAccount } from './useCurate';
import { useAdvancing } from './useEarn';
import { useTxFlow } from './useTxFlow';

function SeatContainer({ row }: { row: CurateRow }) {
  const services = useServices();
  const account = useSeatAccount(row.address);
  const flow = useTxFlow();
  const now = useAdvancing(row.now);
  if (services.status !== 'ready') return null;
  const { seat } = services.services.ports;
  const mine = account.status === 'ready' ? accountOf(row, account.value) : { claims: [], refund: null };
  const writable = seat.capability('claim') === 'live';
  return (
    <SeatCard
      {...seatCardOf(row, now)}
      claims={writable ? mine.claims.map(({ token, amount, label }) => ({ label, onClick: () => flow.run((onState) => seat.claimFees(token.address, amount, onState)) })) : []}
      refund={writable && mine.refund ? { label: mine.refund.label, onClick: () => flow.run((onState) => seat.withdrawRefund(onState)) } : null}
      settle={seat.capability('settle') === 'live' && row.epoch.kind === 'ended' ? { label: 'Settle auction', onClick: () => flow.run((onState) => seat.settle(row.address, onState)) } : null}
      busy={flow.busy}
      status={flow.status}
    >
      <BidContainer row={row} />
    </SeatCard>
  );
}

// one seat at a time: each card carries a bid form, so five stacked cards read badly on a phone
export function CurateContainer({ basket }: { basket?: string }) {
  const curate = useCurate();
  const [picked, setPicked] = useState<string | null>(basket ?? null);
  if (curate.status === 'loading') return <Skeleton lines={5} label="Loading seats" />;
  if (curate.status === 'error') return <p role="alert">Seats could not be read. Retrying.</p>;
  const row = pickedRow(curate.value, picked);
  if (row === undefined) return <p>No basket seats are live yet.</p>;
  return (
    <div className={styles.list}>
      {curate.value.length > 1 ? (
        <label className={styles.picker}>
          <span>Basket</span>
          <select value={row.address} onChange={(e) => setPicked(e.target.value)}>
            {seatOptionsOf(curate.value).map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <SeatContainer key={row.address} row={row} />
    </div>
  );
}
