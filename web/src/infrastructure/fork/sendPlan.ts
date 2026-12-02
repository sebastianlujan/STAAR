import type { TxResult } from '../../application/ports/capability';
import type { TxRequest, TxState, WalletPort } from '../../application/ports/wallet';

export async function sendPlan(wallet: WalletPort, steps: readonly TxRequest[]): Promise<TxResult> {
  let last: TxState = { kind: 'idle' };
  for (const step of steps) {
    last = await wallet.send(step);
    if (last.kind !== 'confirmed') break;
  }
  if (last.kind === 'confirmed') return { kind: 'sent', hash: last.hash };
  return { kind: 'rejected', error: { kind: 'reverted', reason: last.kind === 'reverted' ? last.reason : 'The transaction did not finish.' } };
}
