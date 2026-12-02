'use client';

import { useState } from 'react';
import type { EarnRow } from '../../application/use-cases/listEarn';
import { MAX_UINT128 } from '../../domain/liquidity';
import { useServices } from '../ServicesProvider';
import { LiquidityForm } from '../ui/organisms/LiquidityForm';
import { RANGES, addOrderOf, positionIdOf, rangeNoteOf, type LiquidityDraft } from './liquidityView';
import { useTxFlow } from './useTxFlow';

const INITIAL: LiquidityDraft = { range: 'narrow', amounts: ['', ''], positionId: '' };

export function LiquidityContainer({ row }: { row: EarnRow }) {
  const services = useServices();
  const [draft, setDraft] = useState<LiquidityDraft>(INITIAL);
  const flow = useTxFlow();
  if (services.status !== 'ready') return null;
  const { pool } = services.services.ports;
  const order = addOrderOf(row.pool, draft);
  const positionId = positionIdOf(draft.positionId);
  const edit = (next: Partial<LiquidityDraft>) => {
    flow.reset();
    setDraft((current) => ({ ...current, ...next }));
  };

  return (
    <LiquidityForm
      capability={pool.capability('addRemove')}
      symbols={[row.pool.currencies[0].symbol, row.pool.currencies[1].symbol]}
      ranges={RANGES}
      range={draft.range}
      onRange={(range) => edit({ range })}
      amounts={draft.amounts}
      onAmount={(index, value) => edit({ amounts: index === 0 ? [value, draft.amounts[1]] : [draft.amounts[0], value] })}
      rangeNote={rangeNoteOf(row.pool.tick, order.bounds)}
      add={{
        disabled: !order.valid || flow.busy,
        onClick: () => flow.run((onState) => pool.addLiquidity({ basket: row.address, ...order.bounds, amount0Max: order.amount0Max ?? 0n, amount1Max: order.amount1Max ?? 0n }, onState)),
      }}
      positionId={draft.positionId}
      onPositionId={(value) => edit({ positionId: value })}
      remove={{ disabled: positionId === null || flow.busy, onClick: () => positionId !== null && flow.run((onState) => pool.removeLiquidity(positionId, MAX_UINT128, onState)) }}
      busy={flow.busy}
      status={flow.status}
    />
  );
}
