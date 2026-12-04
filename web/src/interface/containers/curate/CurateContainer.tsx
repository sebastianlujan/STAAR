'use client';

import type { CurateRow } from '../../../application/use-cases/listCurate';
import { useServices } from '../../ServicesProvider';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { SeatCard } from '../../ui/organisms/curate/SeatCard/SeatCard';
import styles from '../shared/EarnContainer.module.css';
import { BidContainer } from './BidContainer';
import { accountOf, seatCardOf } from './curateView';
import { useCurate, useSeatAccount } from './useCurate';
import { useAdvancing } from '../shared/useEarn';
import { useTxFlow } from '../shared/useTxFlow';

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

export function CurateContainer() {
  const curate = useCurate();
  if (curate.status === 'loading') return <Skeleton lines={5} label="Loading seats" />;
  if (curate.status === 'error') return <p role="alert">Seats could not be read. Retrying.</p>;
  if (curate.value.length === 0) return <p>No basket seats are live yet.</p>;
  return (
    <div className={styles.list}>
      {curate.value.map((row) => (
        <SeatContainer key={row.address} row={row} />
      ))}
    </div>
  );
}
