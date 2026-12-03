'use client';

import type { EarnRow } from '../../application/use-cases/listEarn';
import { Skeleton } from '../ui/atoms/Skeleton';
import { EarnPool } from '../ui/organisms/EarnPool';
import { FaqChips } from '../ui/organisms/FaqChips';
import { LiquidityContainer } from './LiquidityContainer';
import { earnPoolOf } from './earnView';
import styles from './EarnContainer.module.css';
import { useAdvancing, useEarn } from './useEarn';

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
      <FaqChips />
      {earn.value.map((row) => (
        <EarnPoolContainer key={row.address} row={row} />
      ))}
    </div>
  );
}
