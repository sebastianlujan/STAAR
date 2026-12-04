import { decodeAbiParameters, decodeFunctionData, encodeAbiParameters, keccak256, parseAbi } from 'viem';
import { describe, expect, it } from 'vitest';
import type { WalletState } from '../../application/ports/wallet';
import { createForkClient } from './client';
import { createForkPool } from './pool';
import { createPoolKeys } from './poolKey';
import { CONNECTED, TX_HASH, createRecordingWallet } from './testing/recordingWallet';
import { BASKET, HOOK, USDG, createWorldChain } from './testing/world';
import { createTokenReader } from './token';

const POOL_ID = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [BASKET, USDG, 0x800000, 60, HOOK]));
const MANAGER = '0x0000000000000000000000000000000000000701';
const PERMIT2 = '0x0000000000000000000000000000000000000602';
const IN_RANGE = { basket: BASKET, tickLower: 13_800, tickUpper: 13_920, amount0Max: 10n ** 9n, amount1Max: 10n ** 9n };

function build(wallet: WalletState = CONNECTED, approved = false) {
  const { wallet: port, sent } = createRecordingWallet(wallet);
  const client = createForkClient(createWorldChain({ approved }).transport);
  const keys = createPoolKeys(client, HOOK, [{ name: 'TECH', vault: BASKET, hook: HOOK, seat: HOOK, poolId: POOL_ID }]);
  const pool = createForkPool({ client, stateView: MANAGER, positionManager: MANAGER, permit2: PERMIT2, wallet: port, keys, tokenOf: createTokenReader(client) });
  return { pool, sent };
}

const selectors = (sent: { data: string }[]) => sent.map((tx) => tx.data.slice(0, 10));

describe('fork pool writes', () => {
  it('is live only with a wallet on the fork chain', () => {
    expect(build({ kind: 'disconnected' }).pool.capability('addRemove')).toBe('preview');
    expect(build().pool.capability('addRemove')).toBe('live');
  });

  it('approves each currency at Permit2 (USDG at the token first), then mints', async () => {
    const { pool, sent } = build();
    expect(await pool.addLiquidity(IN_RANGE)).toEqual({ kind: 'sent', hash: TX_HASH });
    expect(selectors(sent)).toEqual(['0x87517c45', '0x095ea7b3', '0x87517c45', '0xdd46508f']);
    expect(sent.at(-1)?.to).toBe(MANAGER);
    expect(sent.at(-1)?.gasMargin).toBe(120_000n);
  });

  it('skips approvals already in place', async () => {
    const { pool, sent } = build(CONNECTED, true);
    await pool.addLiquidity(IN_RANGE);
    expect(selectors(sent)).toEqual(['0xdd46508f']);
  });

  it('rejects misaligned ticks and empty liquidity without sending', async () => {
    const { pool, sent } = build();
    expect(await pool.addLiquidity({ ...IN_RANGE, tickLower: 13_801 })).toMatchObject({ kind: 'rejected', error: { kind: 'invalid' } });
    expect(await pool.addLiquidity({ ...IN_RANGE, amount0Max: 0n, amount1Max: 0n })).toMatchObject({ kind: 'rejected', error: { kind: 'invalid' } });
    expect(sent).toHaveLength(0);
  });

  it('removes part of a position, or burns it when everything leaves, with no approvals', async () => {
    const { pool, sent } = build();
    await pool.removeLiquidity(7n, 400n);
    await pool.removeLiquidity(7n, 1_000n);
    expect(selectors(sent)).toEqual(['0xdd46508f', '0xdd46508f']);
    expect(sent[0]?.data).not.toBe(sent[1]?.data);
  });


  it('collects income with zero principal decrease and uses the selected partial amount', async () => {
    const { pool, sent } = build();
    for (const amount of [0n, 250n]) {
      await pool.removeLiquidity(7n, amount);
      const tx = sent.at(-1)!;
      const decoded = decodeFunctionData({ abi: parseAbi(['function modifyLiquidities(bytes unlockData, uint256 deadline)']), data: tx.data });
      const [actions, params] = decodeAbiParameters([{ type: 'bytes' }, { type: 'bytes[]' }], decoded.args[0]);
      expect(actions).toBe('0x0111'); // decrease, then collect both currencies; never burn
      const [id, principal] = decodeAbiParameters([{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint128' }, { type: 'uint128' }, { type: 'bytes' }], params[0]!);
      expect([id, principal]).toEqual([7n, amount]);
    }
  });

  it('sends nothing without a wallet', async () => {
    const { pool, sent } = build({ kind: 'disconnected' });
    expect(await pool.addLiquidity(IN_RANGE)).toEqual({ kind: 'unavailable' });
    expect(await pool.removeLiquidity(7n, 1n)).toEqual({ kind: 'unavailable' });
    expect(sent).toHaveLength(0);
  });
});
