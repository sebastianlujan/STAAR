import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BasketExplainersContainer } from './BasketExplainersContainer';

const { updates } = vi.hoisted(() => ({ updates: [] as Array<ReturnType<typeof vi.fn>> }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useMemo: (compute: () => unknown) => compute(),
  useState: (initial: unknown) => { const update = vi.fn(); updates.push(update); return [initial, update]; },
}));
vi.mock('./useBasketLegs', () => ({ useBasketLegs: () => [] }));
vi.mock('../../ServicesProvider', () => ({ useServices: () => ({ status: 'loading' }) }));
vi.mock('./useLegHistory', () => ({ useLegHistory: () => null }));

describe('Inside the basket entry', () => {
  beforeEach(() => { updates.length = 0; });
  it('opens the composition first and keeps the frontier one tab away', () => {
    const result = BasketExplainersContainer({ address: '0x0000000000000000000000000000000000000001', basket: 'TECH', legs: [] });
    const children = result.props.children as ReactElement<{ onOpenComposition?: () => void; onTab?: (tab: 'compare' | 'composition') => void }>[];
    children[0]!.props.onOpenComposition!();
    expect(updates[1]).toHaveBeenLastCalledWith('composition');
    children[2]!.props.onTab!('compare');
    expect(updates[1]).toHaveBeenLastCalledWith('compare');
  });
});
