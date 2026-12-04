'use client';

import { useState } from 'react';
import type { TxResult } from '../../../application/ports/capability';
import type { EarnRow } from '../../../application/use-cases/listEarn';
import { MAX_UINT128 } from '../../../domain/liquidity';
import type { Hex } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { LiquidityForm } from '../../ui/organisms/earn/LiquidityForm/LiquidityForm';
import { positionItemOf } from './positionView';
import { usePositions } from './usePositions';
import { RANGES, addOrderOf, positionIdOf, rangeNoteOf, type LiquidityDraft } from './liquidityView';
import { useGateOf } from '../shared/useGateOf';
import { useTxFlow } from '../shared/useTxFlow';

async function settled(send: Promise<TxResult>, after: (hash: Hex) => unknown): Promise<TxResult> {
  const result = await send;
  if (result.kind === 'sent') await after(result.hash);
  return result;
}

const INITIAL: LiquidityDraft = { range: 'narrow', amounts: ['', ''], positionId: '' };

export function LiquidityContainer({ row }: { row: EarnRow }) {
  const services = useServices();
  const [draft, setDraft] = useState<LiquidityDraft>(INITIAL);
  const flow = useTxFlow();
  const gateOf = useGateOf();
  const owned = usePositions(row.address);
  if (services.status !== 'ready') return null;
  const { pool } = services.services.ports;
  const order = addOrderOf(row.pool, draft);
  const positionId = positionIdOf(draft.positionId);
  const remove = (tokenId: bigint) => flow.run((onState) => settled(pool.removeLiquidity(tokenId, MAX_UINT128, onState), owned.refresh));
  const edit = (next: Partial<LiquidityDraft>) => {
    flow.reset();
    setDraft((current) => ({ ...current, ...next }));
  };

  return (
    <LiquidityForm
      capability={gateOf(pool.capability('addRemove'))}
      symbols={[row.pool.currencies[0].symbol, row.pool.currencies[1].symbol]}
      ranges={RANGES}
      range={draft.range}
      onRange={(range) => edit({ range })}
      amounts={draft.amounts}
      onAmount={(index, value) => edit({ amounts: index === 0 ? [value, draft.amounts[1]] : [draft.amounts[0], value] })}
      rangeNote={rangeNoteOf(row.pool.tick, order.bounds)}
      add={{
        disabled: !order.valid || flow.busy,
        onClick: () => flow.run((onState) => settled(pool.addLiquidity({ basket: row.address, ...order.bounds, amount0Max: order.amount0Max ?? 0n, amount1Max: order.amount1Max ?? 0n }, onState), owned.remember)),
      }}
      positions={owned.positions.map((position) => ({ ...positionItemOf(position, row.pool.tick), disabled: flow.busy, onRemove: () => remove(position.tokenId) }))}
      positionId={draft.positionId}
      onPositionId={(value) => edit({ positionId: value })}
      remove={{ disabled: positionId === null || flow.busy, onClick: () => positionId !== null && remove(positionId) }}
      busy={flow.busy}
      status={flow.status}
    />
  );
}
