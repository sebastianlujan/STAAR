import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BASKET, USDG, samplePool } from '../../../application/testing/fakes';
import { CurateContainer } from './CurateContainer';

const state = vi.hoisted(() => ({ picked: null as string | null, query: vi.fn() }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: () => [state.picked, (value: string | null) => { state.picked = value; }],
}));
vi.mock('./useCurate', () => ({ useCurate: state.query, useSeatAccount: vi.fn() }));

describe('auction review entry', () => {
  beforeEach(() => {
    state.picked = null;
    state.query.mockReturnValue({ status: 'ready', value: [{ address: BASKET, symbol: 'TECH', epoch: { kind: 'idle' }, now: 0, floor: { amount: 40_000_000n, source: 'grade' }, gradeFeePips: 1000, frozen: false, currencies: [samplePool.currencies[0], USDG] }] });
  });

  it('opens the selected basket bid dialog and returns to the unchanged auction list on cancel', () => {
    type Node = ReactElement<{ children: Node[]; onClick: () => void; onClose: () => void; open: boolean; title: string; variant: string }>;
    const first = CurateContainer({}) as Node;
    const [rows, dialog] = first.props.children as unknown as [Node[], Node];
    expect(dialog.props.open).toBe(false);
    rows[0]!.props.children[2]!.props.children[0]!.props.onClick();
    const next = CurateContainer({}) as Node;
    const bid = next.props.children[1]!;
    expect(bid.props).toMatchObject({ open: true, title: 'Bid in TECH fee auction', variant: 'action' });
    bid.props.onClose();
    expect((CurateContainer({}) as Node).props.children[1]!.props.open).toBe(false);
  });
});
