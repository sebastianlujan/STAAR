'use client';

import { useEffect, useRef, useState } from 'react';
import type { EarnRow } from '../../../application/use-cases/listEarn';
import { marketOrder } from '../../../domain/basketInfo';
import { Skeleton } from '../../ui/atoms/Skeleton';
import { EarnPool, type PoolTab } from '../../ui/organisms/earn/EarnPool/EarnPool';
import { TradeTicketDialog } from '../../ui/organisms/shared/TradeTicketDialog/TradeTicketDialog';
import { useServices } from '../../ServicesProvider';
import { LiquidityActionContainer } from './LiquidityActionContainer';
import { LiquidityContainer } from './LiquidityContainer';
import { earnPoolOf } from './earnView';
import styles from '../shared/EarnContainer.module.css';
import { useAdvancing, useEarn } from '../shared/useEarn';
import { usePositions } from './usePositions';

function EarnPoolContainer({ row, focused }: { row: EarnRow; focused: boolean }) {
  const [tab, setTab] = useState<PoolTab | null>(focused ? 'Add' : null);
  const close = () => setTab(null);
  const ref = useRef<HTMLDivElement>(null);
  const owned = usePositions(row.address);
  const services = useServices();
  // the USDG dialog sends real transactions; the demo keeps the simulated paired-asset form
  const live = services.status === 'ready' && services.services.source.kind === 'fork';
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'start' });
  }, [focused]);
  return (
    <div ref={ref} className={styles.pool}>
      <EarnPool {...earnPoolOf(row, useAdvancing(row.now))} onTab={setTab}>
        {live ? (
          tab === null ? null : <LiquidityActionContainer row={row} mode={tab} positions={owned.positions} onClose={close} onMint={owned.remember} onComplete={owned.refresh} />
        ) : (
          <TradeTicketDialog open={tab !== null} label={`${tab === 'Remove' ? 'Withdraw' : 'Add'} ${row.symbol} liquidity`} onClose={close}>
            {tab === null ? null : <LiquidityContainer row={row} tab={tab} onClose={close} />}
          </TradeTicketDialog>
        )}
      </EarnPool>
    </div>
  );
}

// ?basket= opens that pool's Add panel and scrolls to it, as the basket page links it
export function EarnContainer({ basket }: { basket?: string }) {
  const earn = useEarn();
  if (earn.status === 'loading') return <Skeleton lines={5} label="Loading pools" />;
  if (earn.status === 'error') return <p role="alert">Pools could not be read. Retrying.</p>;
  if (earn.value.length === 0) return <p>No basket pools are live yet.</p>;
  return (
    <div>
      {earn.value.toSorted((a, b) => marketOrder(a.symbol) - marketOrder(b.symbol)).map((row) => (
        <EarnPoolContainer key={row.address} row={row} focused={row.address.toLowerCase() === basket?.toLowerCase()} />
      ))}
    </div>
  );
}
