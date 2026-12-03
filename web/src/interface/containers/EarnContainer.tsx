'use client';

import { useState } from 'react';
import type { EarnRow } from '../../application/use-cases/listEarn';
import { useServices } from '../ServicesProvider';
import { Skeleton } from '../ui/atoms/Skeleton';
import { EarnPool, type PoolTab } from '../ui/organisms/EarnPool';
import { FaqChips } from '../ui/organisms/FaqChips';
import { LiquidityContainer } from './LiquidityContainer';
import { earnPoolOf } from './earnView';
import styles from './EarnContainer.module.css';
import { useAdvancing, useEarn } from './useEarn';

function EarnPoolContainer({ row, demo }: { row: EarnRow; demo: boolean }) {
  const [tab, setTab] = useState<PoolTab | null>(null);
  return (
    <EarnPool {...earnPoolOf(row, useAdvancing(row.now), demo)} tab={tab} onTab={setTab}>
      {tab === null ? null : <LiquidityContainer row={row} tab={tab} />}
    </EarnPool>
  );
}

export function EarnContainer() {
  const earn = useEarn();
  const services = useServices();
  const demo = services.status === 'ready' && services.services.source.kind === 'demo';
  if (earn.status === 'loading') return <Skeleton lines={5} label="Loading pools" />;
  if (earn.status === 'error') return <p role="alert">Pools could not be read. Retrying.</p>;
  if (earn.value.length === 0) return <p>No basket pools are live yet.</p>;
  return (
    <div className={styles.list}>
      <FaqChips />
      {earn.value.map((row) => (
        <EarnPoolContainer key={row.address} row={row} demo={demo} />
      ))}
    </div>
  );
}
