'use client';

import { useState } from 'react';
import type { TxResult } from '../../../application/ports/capability';
import type { EarnRow } from '../../../application/use-cases/listEarn';
import { formatAmount } from '../../../domain/amount';
import { MAX_UINT128 } from '../../../domain/liquidity';
import type { Hex } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { LiquidityExitContainer, type LiquidityExit } from '../shared/LiquidityExitContainer';
import { LiquidityForm } from '../../ui/organisms/earn/LiquidityForm/LiquidityForm';
import { positionItemOf } from '../shared/positionView';
import { usePositions } from './usePositions';
import { RANGES, addOrderOf, addPreviewOf, positionIdOf, rangeNoteOf, type LiquidityDraft } from './liquidityView';
import { fillOf } from '../shared/ticketView';
import { useGateOf } from '../shared/useGateOf';
import { useLpBalances } from './useLpBalances';
import { useTxFlow } from '../shared/useTxFlow';

async function settled(send: Promise<TxResult>, after: (hash: Hex) => unknown): Promise<TxResult> {
  const result = await send;
  if (result.kind === 'sent') await after(result.hash);
  return result;
}

const INITIAL: LiquidityDraft = { range: 'narrow', amounts: ['', ''], positionId: '' };

export function LiquidityContainer({ row, tab, onClose }: { row: EarnRow; tab: 'Add' | 'Remove'; onClose: () => void }) {
  const services = useServices();
  const [draft, setDraft] = useState<LiquidityDraft>(INITIAL);
  const flow = useTxFlow();
  const [exit, setExit] = useState<LiquidityExit | null>(null);
  const gateOf = useGateOf();
  const owned = usePositions(row.address);
  const currencies = row.pool.currencies;
  const balances = useLpBalances([currencies[0].address, currencies[1].address]);
  if (services.status !== 'ready') return null;
  const { pool } = services.services.ports;
  // demo simulates the add and remove, as Buy does: the form takes input and no funds move
  const simulated = services.services.source.kind === 'demo';
  const order = addOrderOf(row.pool, draft);
  const positionId = positionIdOf(draft.positionId);
  // the demo simulates a full removal; a live position opens the partial-withdraw and claim review
  const remove = (tokenId: bigint, mode: LiquidityExit['mode'] = 'withdraw') =>
    simulated ? flow.run((onState) => settled(pool.removeLiquidity(tokenId, MAX_UINT128, onState), owned.refresh)) : setExit({ basket: row.address, symbol: row.symbol, tokenId, mode });
  const edit = (next: Partial<LiquidityDraft>) => {
    flow.reset();
    setDraft((current) => ({ ...current, ...next }));
  };
  const setAmount = (index: 0 | 1, value: string) => edit({ amounts: index === 0 ? [value, draft.amounts[1]] : [draft.amounts[0], value] });
  const fundsOf = (index: 0 | 1) => {
    const balance = balances[index];
    const { decimals, symbol } = currencies[index];
    if (balance === null || balance === 0n) return null;
    return { balance: `Balance ${formatAmount(balance, decimals)} ${symbol}`, half: () => setAmount(index, fillOf(balance, 2n, decimals)), max: () => setAmount(index, fillOf(balance, 1n, decimals)) };
  };

  const preview = addPreviewOf(row.symbol, row.seated, [
    { ...currencies[0], balance: balances[0], amount: order.amount0Max },
    { ...currencies[1], balance: balances[1], amount: order.amount1Max },
  ]);

  return (
    <>
    <LiquidityForm
      preview={preview}
      tab={tab}
      pool={row.symbol}
      onClose={onClose}
      capability={simulated ? 'live' : gateOf(pool.capability('addRemove'))}
      simulated={simulated}
      symbols={[currencies[0].symbol, currencies[1].symbol]}
      ranges={RANGES}
      range={draft.range}
      onRange={(range) => edit({ range })}
      amounts={draft.amounts}
      onAmount={setAmount}
      funds={[fundsOf(0), fundsOf(1)]}
      rangeNote={rangeNoteOf(row.pool.tick, order.bounds)}
      add={{
        disabled: !order.valid || preview.error !== null || flow.busy,
        onClick: () => flow.run((onState) => settled(pool.addLiquidity({ basket: row.address, ...order.bounds, amount0Max: order.amount0Max ?? 0n, amount1Max: order.amount1Max ?? 0n }, onState), owned.remember)),
      }}
      positions={owned.positions.map((position) => ({ ...positionItemOf(position, row.pool.tick), disabled: flow.busy, onRemove: () => remove(position.tokenId), onClaim: !simulated && position.liquidity > 0n ? () => remove(position.tokenId, 'claim') : undefined }))}
      positionId={draft.positionId}
      onPositionId={(value) => edit({ positionId: value })}
      remove={{ disabled: positionId === null || flow.busy, onClick: () => positionId !== null && remove(positionId) }}
      busy={flow.busy}
      status={flow.status}
    />
    {exit ? <LiquidityExitContainer selection={exit} onClose={() => setExit(null)} onComplete={owned.refresh} /> : null}
    </>
  );
}
