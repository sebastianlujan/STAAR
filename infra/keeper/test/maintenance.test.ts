import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDripRent, createSettleAuctions } from '../src/application/use-cases/maintenance.ts';
import { address, fakeSeat, memoryLogger } from './fakes.ts';

test('a failing settle is reported and the next basket still runs', async () => {
  const seats = fakeSeat(new Map(), [address(1)]);
  const logger = memoryLogger();
  const failures = await createSettleAuctions({ seats, logger })([address(1), address(2)]);
  assert.deepEqual(failures, [{ duty: 'settle', target: address(1), error: 'settle reverted' }]);
  assert.deepEqual(seats.calls, [`settle ${address(2)}`]);
  assert.equal(logger.lines.filter((line) => line.level === 'warn').length, 1);
});

test('drips each basket on the one seat auction', async () => {
  const seats = fakeSeat();
  await createDripRent({ seats, logger: memoryLogger() })([address(3), address(4)]);
  assert.deepEqual(seats.calls, [`drip ${address(3)}`, `drip ${address(4)}`]);
});
