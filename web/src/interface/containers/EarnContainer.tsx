'use client';

import { useEffect, useRef, useState } from 'react';
import type { EarnRow } from '../../application/use-cases/listEarn';
import { Skeleton } from '../ui/atoms/Skeleton';
import { EarnPool, type PoolTab } from '../ui/organisms/EarnPool';
import { FaqChips } from '../ui/organisms/FaqChips';
import { LiquidityContainer } from './LiquidityContainer';
import { earnPoolOf } from './earnView';
import styles from './EarnContainer.module.css';
import { useAdvancing, useEarn } from './useEarn';

function EarnPoolContainer({ row, focused }: { row: EarnRow; focused: boolean }) {
  const [tab, setTab] = useState<PoolTab | null>(focused ? 'Add' : null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'start' });
  }, [focused]);
  return (
    <div ref={ref} className={styles.pool}>
      <EarnPool {...earnPoolOf(row, useAdvancing(row.now))} tab={tab} onTab={setTab}>
        {tab === null ? null : <LiquidityContainer row={row} tab={tab} />}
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
    <div className={styles.list}>
      <FaqChips />
      {earn.value.map((row) => (
        <EarnPoolContainer key={row.address} row={row} focused={row.address.toLowerCase() === basket?.toLowerCase()} />
      ))}
    </div>
  );
}
