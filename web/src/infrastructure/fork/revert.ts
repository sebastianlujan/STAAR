import { decodeAbiParameters, isHex } from 'viem';
import type { Hex } from '../../domain/types';

const REASONS = new Map<string, string>([
  ['0xb137ccc5', 'Enter an amount above zero.'],
  ['0x7939f424', 'A token approval or balance is too low.'],
  ['0x90b8ec18', 'The token refused the transfer (paused or blocklisted). Try again later.'],
  ['0xf4d678b8', 'Not enough basket shares.'],
  ['0x3f68539a', 'App bug: BASKET needs no Permit2 approval.'],
  ['0x76499fd9', 'This basket has no legs to grade.'],
  ['0x0c75c434', 'A leg has no registered price feed.'],
  ['0xd81b2f2e', 'The Permit2 approval expired. Approve again.'],
  ['0xf96fb071', 'The Permit2 approval is below the amount. Approve again.'],
  ['0x8b063d73', 'The price moved past your slippage limit.'],
  ['0x12bacdd3', 'The swap needed more input than allowed.'],
  ['0x5bf6f916', 'The deadline passed. Submit again.'],
  ['0xbfb22adf', 'The deadline passed. Submit again.'],
  ['0x0ca968d8', 'You do not own this position.'],
  ['0x31e30ad0', 'The price moved: adding needs more than your maximum.'],
  ['0x12816f22', 'The price moved: removing returns less than your minimum.'],
  ['0x486aa307', 'This pool does not exist yet.'],
  ['0x4e487b71', 'Approve the seat as operator, or claim at most your balance.'],
  ['0xaaa1ec40', 'Swaps are paused while the grade is frozen.'],
  ['0x32f31d3f', 'The start price is more than 1% from the basket\'s value per share. Refresh it and try again.'],
  ['0x7ca21554', 'App bug: open the pool with poolKeyOf of a factory basket.'],
  ['0xfc2cf2a9', 'A leg\'s price feed is stale or not positive, so the pool cannot open now.'],
  ['0x15b8ba90', 'App bug: only the pool hook may accrue rent.'],
  ['0xf625a4d7', 'The rent payout fell short, so the swap or liquidity change was refused. Try again.'],
  ['0x7ea5776f', 'Bidding and seat activation are paused while the grade is frozen.'],
  ['0xecf6c66c', 'A term is running. Bidding reopens when it ends.'],
  ['0xd6c15e27', 'Bidding has closed. Settle the auction.'],
  ['0x1ae622ce', 'There is no auction to settle.'],
  ['0xa3b4f4b1', 'The auction is still running.'],
  ['0x19048890', 'Bid at least the floor shown.'],
  ['0xeea5e098', 'This basket\'s pool is not open yet. Open it first.'],
  ['0x3f54720f', 'A leg has no registered price feed.'],
  ['0xea36f2a0', 'The predecessor is not a basket from this factory.'],
  ['0xcee1a397', 'App bug: mine a salt whose basket sorts below USDG.'],
  ['0x9956f877', 'Deploy-time only: the factory requires a locked oracle registry.'],
  ['0x41aa3381', 'Legs must be non-empty, distinct and non-zero, with non-zero units.'],
]);

const EXECUTION_FAILED = '0x2c4029e9';
const WRAPPED_ERROR = '0x90bfb865';
const UNEXPECTED_REVERT_BYTES = '0x6190b2b0';
const EMPTY = 'The call failed without a reason. The input may be encoded wrong.';

const bytesAt = (data: Hex, types: Parameters<typeof decodeAbiParameters>[0], index: number): Hex => {
  const decoded = decodeAbiParameters(types, `0x${data.slice(10)}`);
  return decoded[index] as Hex;
};

// the revert data with the quoter, hook and execution wrappers peeled off
function innermost(data: Hex): Hex {
  const selector = data.slice(0, 10);
  try {
    if (selector === EXECUTION_FAILED) return innermost(bytesAt(data, [{ type: 'uint256' }, { type: 'bytes' }], 1));
    if (selector === WRAPPED_ERROR) {
      const types = [{ type: 'address' }, { type: 'bytes4' }, { type: 'bytes' }, { type: 'bytes' }] as const;
      return innermost(bytesAt(data, types, 2));
    }
    if (selector === UNEXPECTED_REVERT_BYTES) return innermost(bytesAt(data, [{ type: 'bytes' }], 0));
  } catch {
    return data;
  }
  return data;
}

export function reasonOfData(data: Hex): string {
  const inner = innermost(data);
  if (inner === '0x') return EMPTY;
  const selector = inner.slice(0, 10);
  return REASONS.get(selector) ?? `Reverted (${selector}).`;
}

const USER_REJECTED = 4001;

function dataOf(error: unknown): Hex | null {
  const hit =
    typeof error === 'object' && error !== null && 'walk' in error && typeof error.walk === 'function'
      ? (error.walk((cause: unknown) => typeof cause === 'object' && cause !== null && 'data' in cause && isHex(cause.data)) as { data: Hex } | null)
      : null;
  return hit?.data ?? null;
}

// the innermost custom error selector of a revert, or null when the error carries no revert data
export function selectorOfError(error: unknown): Hex | null {
  const data = dataOf(error);
  return data === null ? null : (innermost(data).slice(0, 10) as Hex);
}

export function reasonOfError(error: unknown): string {
  const data = dataOf(error);
  if (data !== null) return reasonOfData(data);
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  if (code === USER_REJECTED) return 'You rejected the request in your wallet.';
  return error instanceof Error ? (error.message.split('\n')[0] ?? 'The call failed.') : 'The call failed.';
}
