import type { TxResult } from '../../application/ports/capability';
import type { TxProgress, TxRequest, TxState, WalletPort } from '../../application/ports/wallet';
import type { Address } from '../../domain/types';

// the first swap or liquidity change in a block can pay out rent inside the hook, up to about 115k gas
export const RENT_GAS_MARGIN = 120_000n;
export const withRentMargin = (tx: TxRequest): TxRequest => ({ ...tx, gasMargin: RENT_GAS_MARGIN });

export const signerOf = (wallet: WalletPort): Address | null => {
  const state = wallet.state();
  return state.kind === 'connected' && state.onForkChain ? state.address : null;
};

export async function sendPlan(wallet: WalletPort, steps: readonly TxRequest[], onState?: TxProgress): Promise<TxResult> {
  let last: TxState = { kind: 'idle' };
  for (const step of steps) {
    last = await wallet.send(step, onState);
    if (last.kind !== 'confirmed') break;
  }
  if (last.kind === 'confirmed') return { kind: 'sent', hash: last.hash };
  return { kind: 'rejected', error: { kind: 'reverted', reason: last.kind === 'reverted' ? last.reason : 'The transaction did not finish.' } };
}

export async function guarded(wallet: WalletPort, plan: (user: Address) => Promise<readonly TxRequest[] | TxResult>, onState?: TxProgress): Promise<TxResult> {
  const user = signerOf(wallet);
  if (user === null) return { kind: 'unavailable' };
  try {
    const steps = await plan(user);
    return 'kind' in steps ? steps : await sendPlan(wallet, steps, onState);
  } catch {
    return { kind: 'rejected', error: { kind: 'unreachable' } };
  }
}
