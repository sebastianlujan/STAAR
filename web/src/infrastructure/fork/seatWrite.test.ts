import { encodeAbiParameters, keccak256 } from 'viem';
import { describe, expect, it } from 'vitest';
import type { BlockTicker } from './blockTicker';
import { createForkClient } from './client';
import { createForkRisk } from './risk';
import { createForkSeat } from './seat';
import { createPoolKeys } from './poolKey';
import { createForkSnapshot } from './snapshot';
import { CONNECTED, TX_HASH, createRecordingWallet } from './testing/recordingWallet';
import { BASKET, HOOK, ORACLE, USDG, createWorldChain } from './testing/world';

const POOL_ID = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [BASKET, USDG, 0x800000, 60, HOOK]));
const MANAGER = '0x0000000000000000000000000000000000000701';
const ticker: BlockTicker = { onBlock: () => () => undefined, watchHealth: () => () => undefined };
const storage = { readRisk: async () => null, readRent: async () => null };

function build(connected = true, approved = false) {
  const { wallet, sent } = createRecordingWallet(connected ? CONNECTED : { kind: 'disconnected' });
  const client = createForkClient(createWorldChain({ approved }).transport);
  const keys = createPoolKeys(client, HOOK, [{ name: 'TECH', vault: BASKET, hook: HOOK, seat: HOOK, poolId: POOL_ID }]);
  const seat = createForkSeat({ client, seat: HOOK, poolManager: MANAGER, wallet, keys, storage, ticker });
  const risk = createForkRisk({ snapshot: createForkSnapshot({ client, hook: HOOK, oracle: ORACLE }), storage, ticker, wallet, oracle: ORACLE });
  return { seat, risk, sent };
}

const selectors = (sent: { data: string }[]) => sent.map((tx) => tx.data.slice(0, 10));

describe('fork seat writes', () => {
  it('approves USDG to the seat before a bid, only when short', async () => {
    const short = build();
    expect(await short.seat.bid(BASKET, 10n)).toEqual({ kind: 'sent', hash: TX_HASH });
    expect(selectors(short.sent)).toEqual(['0x095ea7b3', '0x59d667a5']);
    expect(short.sent.map((tx) => tx.to)).toEqual([USDG, HOOK]);
    const covered = build(true, true);
    await covered.seat.bid(BASKET, 10n);
    expect(selectors(covered.sent)).toEqual(['0x59d667a5']);
  });

  it('sends settle, drip and the refund withdrawal to the seat', async () => {
    const { seat, sent } = build();
    await seat.settle(BASKET);
    await seat.payOutRent(BASKET);
    await seat.withdrawRefund();
    expect(selectors(sent)).toEqual(['0x6a256b29', '0x67a5cd06', '0x110f8874']);
    expect(sent.every((tx) => tx.to === HOOK)).toBe(true);
  });

  it('claims fees directly once the seat is an operator', async () => {
    const { seat, sent } = build();
    await seat.claimFees(USDG, 5n);
    expect(selectors(sent)).toEqual(['0x5c46ff99']);
  });

  it('forwards the state of the approval and the bid', async () => {
    const { seat } = build();
    const seen: string[] = [];
    await seat.bid(BASKET, 10n, (state) => seen.push(state.kind));
    expect(seen).toEqual(['confirmed', 'confirmed']);
  });

  it('pokes the grade at the oracle', async () => {
    const { risk, sent } = build();
    await risk.refresh(BASKET);
    expect(sent).toHaveLength(1);
    expect([sent[0]?.to, selectors(sent)[0]]).toEqual([ORACLE, '0xb1a997ac']);
  });

  it('is live with a wallet on the fork and sends nothing without one', async () => {
    const { seat, risk, sent } = build(false);
    expect([seat.capability('bid'), risk.capability('refresh'), build().seat.capability('claim'), build().risk.capability('refresh')]).toEqual(['preview', 'preview', 'live', 'live']);
    expect([await seat.bid(BASKET, 1n), await seat.settle(BASKET), await risk.refresh(BASKET)]).toEqual([{ kind: 'unavailable' }, { kind: 'unavailable' }, { kind: 'unavailable' }]);
    expect(sent).toHaveLength(0);
  });
});
