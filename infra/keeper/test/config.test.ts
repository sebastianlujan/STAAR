import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deploymentSchema, parseEnv } from '../src/infrastructure/config.ts';

const valid = {
  chainId: 46630,
  hook: '0x319724394D3A0e3669269846abE664Cd621f9f6A',
  marketFeed: '0x80901d846d5D7B030F26B480776EE3b29374C2ae',
  mirrors: [{ source: 'robinhood:SPY', mirror: '0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15' }],
};

test('accepts a valid deployment', () => {
  assert.equal(deploymentSchema.parse(valid).mirrors[0]?.source, 'robinhood:SPY');
});

test('rejects unchecksummed addresses, unknown feeds, other chains and the old per-pool fields', () => {
  assert.equal(deploymentSchema.safeParse({ ...valid, hook: valid.hook.toLowerCase() }).success, false);
  assert.equal(deploymentSchema.safeParse({ ...valid, mirrors: [{ ...valid.mirrors[0], source: 'robinhood:X' }] }).success, false);
  assert.equal(deploymentSchema.safeParse({ ...valid, chainId: 4663 }).success, false);
  assert.equal(deploymentSchema.safeParse({ ...valid, seats: [] }).success, false);
});

test('applies env defaults and never echoes a bad private key', () => {
  const env = parseEnv({});
  assert.equal(env.KEEPER_SEED_DAYS, 150);
  assert.equal(env.KEEPER_BATCH_SIZE, 100);
  const secret = `0x${'ab'.repeat(31)}`;
  assert.throws(() => parseEnv({ KEEPER_PRIVATE_KEY: secret }), (error: Error) => !error.message.includes(secret));
});
