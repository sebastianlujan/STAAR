'use client';

import type { EarnRow } from '../../../application/use-cases/listEarn';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { EarnPool } from '../../ui/organisms/earn/EarnPool/EarnPool';
import { LiquidityContainer } from './LiquidityContainer';
import { earnPoolOf } from './earnView';
import styles from '../shared/EarnContainer.module.css';
import { useAdvancing, useEarn } from '../shared/useEarn';

function EarnPoolContainer({ row }: { row: EarnRow }) {
  return (
    <EarnPool {...earnPoolOf(row, useAdvancing(row.now))}>
      <LiquidityContainer row={row} />
    </EarnPool>
  );
}

export function EarnContainer() {
  const earn = useEarn();
  if (earn.status === 'loading') return <Skeleton lines={5} label="Loading pools" />;
  if (earn.status === 'error') return <p role="alert">Pools could not be read. Retrying.</p>;
  if (earn.value.length === 0) return <p>No basket pools are live yet.</p>;
  return (
    <div className={styles.list}>
      {earn.value.map((row) => (
        <EarnPoolContainer key={row.address} row={row} />
      ))}
    </div>
  );
}
