'use client';

import { marketOrder } from '../../../domain/basketInfo';

import { useEffect, useRef, useState } from 'react';
import type { EarnRow } from '../../../application/use-cases/listEarn';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { EarnPool, type PoolTab } from '../../ui/organisms/earn/EarnPool/EarnPool';
import { usePositions } from './usePositions';
import { LiquidityActionContainer } from './LiquidityActionContainer';
import { principalInQuote } from '../../../domain/liquidityDeposit';
import { formatAmount } from '../../../domain/amount';
import { useWalletState } from '../shared/useWalletState';
import { earnPoolOf } from './earnView';
import styles from '../shared/EarnContainer.module.css';
import { useAdvancing, useEarn } from '../shared/useEarn';

function EarnPoolContainer({ row, focused }: { row: EarnRow; focused: boolean }) {
  const [tab, setTab] = useState<PoolTab | null>(focused ? 'Add' : null);
  const ref = useRef<HTMLDivElement>(null);
  const owned = usePositions(row.address);
  const wallet = useWalletState();
  const principal = owned.positions.reduce((sum, position) => sum + principalInQuote(row.pool, position), 0n);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'start' });
  }, [focused]);
  return (
    <div ref={ref} className={styles.pool}>
      <EarnPool {...earnPoolOf(row, useAdvancing(row.now))} tab={tab} onTab={setTab} hasPositions={owned.positions.length > 0} liquidityValue={wallet.kind === 'connected' && wallet.onForkChain ? `≈ $${formatAmount(principal, row.pool.currencies[1].decimals, 2)}` : undefined}>
        {tab === null ? null : <LiquidityActionContainer row={row} mode={tab} positions={owned.positions} onClose={() => setTab(null)} onMint={owned.remember} onComplete={owned.refresh} />}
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
