'use client';

import { marketOrder } from '../../../domain/basketInfo';

import Link from 'next/link';
import { useState } from 'react';
import type { CurateRow } from '../../../application/use-cases/listCurate';
import { useServices } from '../../ServicesProvider';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { SeatCard } from '../../ui/organisms/curate/SeatCard/SeatCard';
import { ChartDialog } from '../../ui/organisms/basket/ChartDialog/ChartDialog';
import { Arrow, ws } from '../../ui/organisms/shared/Workspace/Workspace';
import { formatAmount } from '../../../domain/amount';
import { feeText } from '../../../domain/fee';
import { TERM_SECONDS } from '../../../domain/seat';
import { BidContainer } from './BidContainer';
import { accountOf, pickedRow, seatCardOf } from './curateView';
import { useCurate, useSeatAccount } from './useCurate';
import { useAdvancing } from '../shared/useEarn';
import { useTxFlow } from '../shared/useTxFlow';

function SeatContainer({ row, onClose }: { row: CurateRow; onClose: () => void }) {
  const services = useServices();
  const account = useSeatAccount(row.address);
  const flow = useTxFlow();
  const now = useAdvancing(row.now);
  if (services.status !== 'ready') return null;
  const { seat } = services.services.ports;
  const mine = account.status === 'ready' ? accountOf(row, account.value) : { claims: [], refund: null };
  const writable = seat.capability('claim') === 'live';
  const details = (
    <SeatCard
      {...seatCardOf(row, now)}
      claims={writable ? mine.claims.map(({ token, amount, label }) => ({ label, onClick: () => flow.run((onState) => seat.claimFees(token.address, amount, onState)) })) : []}
      refund={writable && mine.refund ? { label: mine.refund.label, onClick: () => flow.run((onState) => seat.withdrawRefund(onState)) } : null}
      settle={seat.capability('settle') === 'live' && row.epoch.kind === 'ended' ? { label: 'Settle auction', onClick: () => flow.run((onState) => seat.settle(row.address, onState)) } : null}
      busy={flow.busy}
      status={flow.status}
    />
  );
  return <BidContainer row={row} onCancel={onClose} details={details} />;
}

const PILL = { idle: 'Open to bid', open: 'Auction open', ended: 'Awaiting settlement', term: 'Seated' } as const;
const termText = TERM_SECONDS % 86_400 === 0 ? `${TERM_SECONDS / 86_400} day${TERM_SECONDS === 86_400 ? '' : 's'}` : `${TERM_SECONDS / 3_600} hours`;

// Review bid opens the reference action dialog; live seat management stays available inside it.
export function CurateContainer({ basket }: { basket?: string }) {
  const curate = useCurate();
  const [picked, setPicked] = useState<string | null>(basket ?? null);
  if (curate.status === 'loading') return <Skeleton lines={5} label="Loading seats" />;
  if (curate.status === 'error') return <p role="alert">Seats could not be read. Retrying.</p>;
  if (curate.value.length === 0) return <p>No basket seats are live yet.</p>;
  const open = picked === null ? undefined : pickedRow(curate.value, picked);
  return (
    <div>
      {curate.value.toSorted((a, b) => marketOrder(a.symbol) - marketOrder(b.symbol)).map((row) => {
        const usdg = row.currencies[1];
        const expanded = open?.address === row.address;
        return (
          <article key={row.address} className={ws.row} aria-label={`${row.symbol} auction`}>
            <div className={ws.rowTop}>
              <h3>{row.symbol} auction</h3>
              <span className={ws.pill}>{PILL[row.epoch.kind]}</span>
            </div>
            <dl className={ws.facts}>
              <div>
                <dt>Starting rent floor</dt>
                <dd>{`${formatAmount(row.floor.amount, usdg.decimals, 2)} ${usdg.symbol}`}</dd>
              </div>
              <div>
                <dt>Seat term</dt>
                <dd>{termText}</dd>
              </div>
              <div>
                <dt>Swap fee received</dt>
                <dd>{feeText(row.gradeFeePips)}</dd>
              </div>
            </dl>
            <div className={ws.rowAction}>
              <button type="button" className={ws.button} aria-pressed={expanded} onClick={() => setPicked(expanded ? null : row.address)}>
                Review bid
              </button>
              <Link className={`${ws.textButton} ${ws.push}`} href={`/app/b/${row.address}`}>
                Inspect basket <Arrow />
              </Link>
            </div>
          </article>
        );
      })}
      <ChartDialog open={open !== undefined} variant="action" title={open ? `Bid in ${open.symbol} fee auction` : 'Fee auction'} note="" closeLabel="Close bid" onClose={() => setPicked(null)}>
        {open ? <SeatContainer key={open.address} row={open} onClose={() => setPicked(null)} /> : null}
      </ChartDialog>
    </div>
  );
}
