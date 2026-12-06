'use client';

import { useEffect, useState } from 'react';
import type { Position } from '../../../application/ports/pool';
import type { Address } from '../../../domain/types';
import { withdrawalLiquidity } from '../../../domain/withdrawal';
import { useServices } from '../../ServicesProvider';
import { ChartDialog } from '../../ui/organisms/shared/ChartDialog/ChartDialog';
import { TxStatus } from '../../ui/molecules/TxStatus';
import { ws } from '../../ui/organisms/shared/Workspace/Workspace';
import { useTxFlow } from './useTxFlow';
import { useWalletState } from './useWalletState';
import styles from './LiquidityExitContainer.module.css';

export type LiquidityExit = { basket: Address; symbol: string; tokenId: bigint; mode: 'withdraw' | 'claim' };

export function LiquidityExitContainer({ selection, onClose, onComplete }: { selection: LiquidityExit; onClose: () => void; onComplete?: () => void }) {
  const services = useServices();
  const wallet = useWalletState();
  const flow = useTxFlow();
  const [position, setPosition] = useState<Position | null | 'loading'>('loading');
  const [percent, setPercent] = useState(100);
  const [reviewing, setReviewing] = useState(selection.mode === 'claim');
  const [complete, setComplete] = useState(false);
  const owner = wallet.kind === 'connected' ? wallet.address : null;
  const ready = services.status === 'ready' ? services.services : null;
  useEffect(() => {
    if (!ready || !owner) return;
    let active = true;
    ready.ports.pool.readPositions(selection.basket, [selection.tokenId], owner).then(
      (positions) => active && setPosition(positions.find((p) => p.tokenId === selection.tokenId) ?? null),
      () => active && setPosition(null),
    );
    return () => { active = false; };
  }, [ready, owner, selection]);
  const claim = selection.mode === 'claim';
  const held = typeof position === 'object' && position !== null ? position.liquidity : 0n;
  const amount = claim ? held > 0n ? 0n : null : withdrawalLiquidity(held, percent);
  const confirm = () => {
    if (!ready || amount === null) return;
    flow.run(async (onState) => {
      const result = await ready.ports.pool.removeLiquidity(selection.tokenId, amount, onState);
      if (result.kind === 'sent') { setComplete(true); onComplete?.(); }
      return result;
    });
  };
  return <ChartDialog open title={claim ? `Claim ${selection.symbol} LP income` : `Withdraw ${selection.symbol} liquidity`} closeLabel="Close liquidity review" note="" narrow onClose={onClose}>
    <p>Position {selection.tokenId.toString()}. {claim ? 'Collect the fees and rent already accrued by this position. Principal stays invested.' : 'Return a share of your position to your wallet. Withdrawals remain available when swaps are frozen.'}</p>
    {position === 'loading' ? <p role="status">Reading your position…</p> : position === null ? <p role="alert">This position is unavailable, belongs to another wallet or belongs to another pool.</p> : <>
      {!claim && !reviewing ? <div className={styles.amount}>
        <label htmlFor="withdraw-percent">Position to withdraw</label>
        <div><input id="withdraw-percent" type="number" min={1} max={100} step={1} value={percent} onChange={(event) => setPercent(Number(event.target.value))} /><span>%</span></div>
        <div className={styles.presets}>{[25, 50, 75, 100].map((value) => <button type="button" key={value} aria-pressed={percent === value} onClick={() => setPercent(value)}>{value}%</button>)}</div>
      </div> : null}
      <div className={ws.flowLine}><span>Pool</span><strong>{selection.symbol} / USDG</strong></div>
      <div className={ws.flowLine}><span>Principal withdrawn</span><strong>{claim ? 'None' : `${percent}% of this position`}</strong></div>
      <div className={ws.flowLine}><span>Receiving assets</span><strong>{selection.symbol} + USDG</strong></div>
      <div className={ws.flowLine}><span>Accrued income amount</span><strong>Unavailable</strong></div>
      <p className={styles.note}>Exact output depends on the pool at execution. This view does not read accrued LP income. Collection transfers existing earnings and does not create new income. Withdrawals currently use zero minimum token outputs.</p>
      {complete ? <p role="status">{claim ? 'Collection' : 'Withdrawal'} confirmed on chain. Balances are refreshing.</p> : <div className={ws.rowAction}>
        <button type="button" className={ws.button} disabled={flow.busy} onClick={reviewing && !claim ? () => setReviewing(false) : onClose}>{reviewing && !claim ? 'Back' : 'Cancel'}</button>
        <button type="button" className={`${ws.button} ${ws.primary}`} disabled={amount === null || flow.busy} onClick={reviewing ? confirm : () => setReviewing(true)}>{flow.busy ? 'Waiting for wallet…' : reviewing ? claim ? 'Confirm claim' : 'Confirm withdrawal' : 'Review withdrawal'}</button>
      </div>}
    </>}
    {flow.status ? <TxStatus {...flow.status} /> : null}
  </ChartDialog>;
}
