import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aggregatorRoundOf, FIRST_ROUND, firstRoundOfNextPhase, phaseOf } from '../src/domain/round.ts';

test('round ids pack the phase above 64 bits of aggregator round', () => {
  const live = 36893488147419104039n; // SPYon on Ethereum, phase 2 round 807
  assert.equal(phaseOf(live), 2n);
  assert.equal(aggregatorRoundOf(live), 807n);
  assert.equal(FIRST_ROUND, (1n << 64n) | 1n);
  assert.equal(firstRoundOfNextPhase(live), (3n << 64n) | 1n);
});
