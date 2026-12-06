'use client';

import { isSeated } from '../../../domain/seat';
import type { Address } from '../../../domain/types';
import { MoneyFlow } from '../../ui/molecules/MoneyFlow/MoneyFlow';
import { useWatched } from '../shared/useWatched';

export function MoneyFlowContainer({ address, symbol, className }: { address: Address; symbol: string; className?: string }) {
  const seat = useWatched((ports) => ports.seat.watchSeat(address), `seat:${address}`);
  if (seat.status !== 'ready') return null;
  return (
    <div className={className}>
      <MoneyFlow symbol={symbol} seated={isSeated(seat.value.term, seat.value.now)} />
    </div>
  );
}
