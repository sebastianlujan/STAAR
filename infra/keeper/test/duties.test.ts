import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunk } from '../src/domain/chunk.ts';
import { planDuties, ZERO_ADDRESS, type Address, type BasketSnapshot } from '../src/domain/duties.ts';
import { address } from './fakes.ts';

const NOW = 1_000_000n;
const basket = (n: number, bidder: Address = ZERO_ADDRESS, auctionEnd = 0n): BasketSnapshot => ({
  basket: address(n),
  bidder,
  auctionEnd,
});

test('drips every basket, which pokes its grade, and samples only when a day is ready', () => {
  assert.deepEqual(planDuties({ nextDay: null, baskets: [basket(1), basket(2)] }, NOW), [
    { kind: 'drip', basket: address(1) },
    { kind: 'drip', basket: address(2) },
  ]);
  assert.deepEqual(planDuties({ nextDay: 7n, baskets: [] }, NOW), [{ kind: 'sample', day: 7n }]);
});

test('settles an ended auction with a bidder before the drips', () => {
  assert.deepEqual(planDuties({ nextDay: null, baskets: [basket(1, address(9), NOW)] }, NOW), [
    { kind: 'settle', basket: address(1) },
    { kind: 'drip', basket: address(1) },
  ]);
});

test('does not settle a running or empty auction', () => {
  const duties = planDuties({ nextDay: null, baskets: [basket(1, address(9), NOW + 1n), basket(2)] }, NOW);
  assert.deepEqual(
    duties.filter((duty) => duty.kind === 'settle'),
    [],
  );
});

test('chunks rounds into batches', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 2), []);
});
