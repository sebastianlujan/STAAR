import { describe, expect, it } from 'vitest';
import { feedAbi } from './abi';
import { createForkClient, forkTransport, orNull } from './client';
import { OFFLINE, REVERT, createFakeChain } from './testing/fakeChain';

const FEED = '0x0000000000000000000000000000000000000f01';

function read(outcome: typeof REVERT | typeof OFFLINE) {
  const { transport } = createFakeChain({ abis: [feedAbi], block: () => ({ number: 1n, timestamp: 1n }), answer: () => outcome });
  return orNull(createForkClient(transport).readContract({ address: FEED, abi: feedAbi, functionName: 'latestRoundData' }));
}

describe('fork client', () => {
  it('accepts only a same-origin rpc', () => {
    expect(() => forkTransport('/rpc', 'https://app.example')).not.toThrow();
    expect(() => forkTransport('https://evil.example/rpc', 'https://app.example')).toThrow('same-origin');
    expect(() => forkTransport('/rpc', 'http://app.example')).toThrow('same-origin');
  });

  it('reads a revert as null and lets a lost connection through', async () => {
    expect(await read(REVERT)).toBeNull();
    await expect(read(OFFLINE)).rejects.toThrow();
  });
});
