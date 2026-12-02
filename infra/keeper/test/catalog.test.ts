import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAddress } from 'viem';
import { FEED_CATALOG } from '../src/infrastructure/feeds.ts';
import { formatAge, formatAnswer } from '../src/interface/cli/format.ts';

test('every catalog address is checksummed and keyed provider:symbol', () => {
  for (const [key, entry] of Object.entries(FEED_CATALOG)) {
    assert.equal(getAddress(entry.address), entry.address, key);
    assert.equal(key, `${entry.provider}:${entry.symbol}`);
  }
  assert.equal(Object.keys(FEED_CATALOG).length, 13);
});

test('the catalog is frozen', () => {
  assert.ok(Object.isFrozen(FEED_CATALOG) && Object.isFrozen(FEED_CATALOG['robinhood:SPY']));
});

test('answers format from 8-decimal integers without floats', () => {
  assert.equal(formatAnswer(73_854_664_054n), '738.54664054');
  assert.equal(formatAnswer(5n), '0.00000005');
  assert.equal(formatAnswer(-150_000_000n), '-1.50000000');
  assert.equal(formatAge(55_433n), '15h23m');
});
