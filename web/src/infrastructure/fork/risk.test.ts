import { describe, expect, it, vi } from 'vitest';
import { BASKET as FAKE_BASKET, createFakeRisk } from '../../application/testing/fakes';
import { feeOf } from '../../domain/fee';
import { hookAbi, oracleAbi } from './abi';
import type { BlockTicker } from './blockTicker';
import { createForkClient } from './client';
import { createForkRisk } from './risk';
import { createRecordingWallet } from './testing/recordingWallet';
import { createForkSnapshot } from './snapshot';
import type { ForkStorage } from './storage';
import { riskContract } from './testing/portContracts';
import { BASKET, FEES, HOOK, ORACLE, createWorldChain } from './testing/world';

const ticker: BlockTicker = { onBlock: () => () => undefined, watchHealth: () => () => undefined };
const storage: ForkStorage = { readRisk: async () => null, readRent: async () => null };

function build() {
  const client = createForkClient(createWorldChain().transport);
  const snapshot = createForkSnapshot({ client, hook: HOOK, oracle: ORACLE });
  return { client, risk: createForkRisk({ snapshot, storage, ticker, wallet: createRecordingWallet().wallet, oracle: ORACLE }) };
}

riskContract('fake', createFakeRisk, FAKE_BASKET);
riskContract('fork', () => build().risk, BASKET);

describe('fork risk', () => {
  it('reports the grade and fee that the chain reports', async () => {
    const { risk, client } = build();
    const read = await risk.readRisk(BASKET);
    const [notch, frozen] = await client.readContract({ address: ORACLE, abi: oracleAbi, functionName: 'riskOf', args: [BASKET] });
    const fee = await client.readContract({ address: HOOK, abi: hookAbi, functionName: 'feeByNotch', args: [notch] });
    expect(read.onchain).toEqual({ notch, frozen });
    expect(feeOf(read.fees, read.onchain.notch)).toBe(fee);
    expect(read.fees).toEqual(FEES);
  });

  it('carries the storage read, an unknown hysteresis and no grade history', async () => {
    const stored = { notch: 7, frozen: false, pendingNotch: 7, pendingSince: 0, pokedAt: 1 } as const;
    const snapshot = createForkSnapshot({ client: build().client, hook: HOOK, oracle: ORACLE });
    const risk = createForkRisk({ snapshot, storage: { ...storage, readRisk: vi.fn(async () => stored) }, ticker, wallet: createRecordingWallet().wallet, oracle: ORACLE });
    expect(await risk.readRisk(BASKET)).toMatchObject({ stored, hysteresis: { known: false } });
    expect(risk.capability('gradeHistory')).toBe('unavailable');
    expect(await risk.gradeHistory(BASKET, '1M')).toEqual([]);
  });
});
