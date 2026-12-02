import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  encodeErrorResult,
  type Address,
  type PublicClient,
} from 'viem';
import { createDripRent, createSettleAuctions } from '../src/application/use-cases/maintenance.ts';
import { createMirrorFeeds } from '../src/application/use-cases/mirror-feeds.ts';
import { createRunTick } from '../src/application/use-cases/run-tick.ts';
import { createSampleReadyDays } from '../src/application/use-cases/sample-ready-days.ts';
import { gridTime } from '../src/domain/calendar.ts';
import type { Round } from '../src/domain/round.ts';
import { riskOracleAbi } from '../src/infrastructure/abis.ts';
import { mirrorFeedSource } from '../src/infrastructure/adapters/feed-source.ts';
import { mirrorAggregatorWriter } from '../src/infrastructure/adapters/mirror-writer.ts';
import { viemRiskOracle } from '../src/infrastructure/adapters/risk-oracle.ts';
import { chainClock } from '../src/infrastructure/adapters/runtime.ts';
import { viemSeatAuction } from '../src/infrastructure/adapters/seat-auction.ts';
import { readHookWiring, viemBasketFactory } from '../src/infrastructure/adapters/starr-hook.ts';
import { dryRunTxSender } from '../src/infrastructure/adapters/tx-sender.ts';
import { address, fakeFeed, fakeSeat, id, memoryLogger, round } from './fakes.ts';

const MON = 20_500n;
const NOW = gridTime(MON + 1n) + 600n;
const oracleAddress = address(0x10);
const mirrorAddress = address(0x20);
const token = address(0x30);
const basket = address(0x40);
const seatAddress = address(0x50);
const hookAddress = address(0x60);
const factoryAddress = address(0x70);

const revert = (functionName: string, errorName: string) =>
  new ContractFunctionExecutionError(
    new ContractFunctionRevertedError({
      abi: riskOracleAbi,
      data: encodeErrorResult({ abi: riskOracleAbi, errorName } as Parameters<typeof encodeErrorResult>[0]),
      functionName,
    }),
    { abi: riskOracleAbi, functionName },
  );

// A testnet in memory: one mirror that serves as both market and asset feed is enough for the wiring
const testnet = (mirrored: readonly Round[], firstDay: bigint) => {
  const rounds = new Map(mirrored.map((r) => [r.id, r]));
  const tuple = (r: Round) => [r.id, r.answer, r.updatedAt, r.updatedAt, r.id] as const;
  const reads: Record<string, (args: readonly unknown[]) => unknown> = {
    latestRoundId: () => mirrored.at(-1)!.id,
    firstRoundId: () => mirrored[0]!.id,
    getRoundData: ([roundId]) => {
      const r = rounds.get(roundId as bigint);
      if (r === undefined) throw revert('getRoundData', 'StarrRiskOracle_NoDayReady');
      return tuple(r);
    },
    nextDay: () => {
      if (gridTime(firstDay) > NOW) throw revert('nextDay', 'StarrRiskOracle_NoDayReady');
      return Number(firstDay);
    },
    assets: () => [token],
    feedOf: () => mirrorAddress,
    marketState: () => ({ lastRound: 0n }),
    assetState: () => ({ lastRound: 0n }),
    RISK_READER: () => oracleAddress,
    SEATS: () => seatAddress,
    REGISTRY: () => factoryAddress,
    basketCount: () => 1n,
    basketAt: ([index]) => (index === 0n ? basket : assert.fail('basketAt out of range')),
    auction: ([of]) => (of === basket ? { bidder: address(0x99), end: Number(NOW - 1n), amount: 1n } : assert.fail()),
  };
  return {
    readContract: async ({ functionName, args = [] }: { functionName: string; args?: readonly unknown[] }) =>
      reads[functionName]!(args),
    getBlock: async () => ({ timestamp: NOW }),
  } as unknown as PublicClient;
};

test('a dry-run tick plans and logs every duty without sending a transaction', async () => {
  const logger = memoryLogger();
  const send = dryRunTxSender(logger);
  const mirrored = [round(1n, 40n, gridTime(MON - 3n) - 60n), round(1n, 41n, gridTime(MON) - 60n)];
  const target = testnet(mirrored, MON - 3n);
  const source = fakeFeed([...mirrored, round(1n, 42n, gridTime(MON + 1n) - 60n)]);
  const clock = chainClock(target);
  const wiring = await readHookWiring(target, hookAddress);
  const oracle = viemRiskOracle(target, send, wiring.oracle, mirrorAddress);
  const seats = viemSeatAuction(target, send, wiring.seats);

  const runTick = createRunTick({
    oracle,
    factory: viemBasketFactory(target, wiring.factory),
    seats,
    clock,
    logger,
    mirrorFeeds: createMirrorFeeds({
      pairs: [{ name: 'robinhood:SPY', source, mirror: mirrorAggregatorWriter(target, send, mirrorAddress) }],
      clock,
      logger,
      seedDays: 150n,
      batchSize: 100,
    }),
    sampleReadyDays: createSampleReadyDays({
      oracle,
      feedSource: (feed: Address) => mirrorFeedSource(target, feed),
      clock,
      logger,
      maxDays: 300,
    }),
    settleAuctions: createSettleAuctions({ seats, logger }),
    dripRent: createDripRent({ seats, logger }),
  });

  const report = await runTick();
  const unsent = logger.lines.filter((line) => line.message === 'dry run, not sent').map((line) => line.fields.functionName);
  assert.deepEqual(report.mirrored, [{ name: 'robinhood:SPY', copied: 1 }]);
  assert.deepEqual(report.sampledDays, [MON - 3n, MON, MON + 1n]);
  assert.deepEqual(unsent, ['setRounds', 'sample', 'sample', 'sample', 'settle', 'drip']);
  assert.deepEqual(report.failures, []);
  const sampled = logger.lines.filter((line) => line.message === 'sampled').map((line) => line.fields.marketHint);
  // The mirror still ends at round 41 in a dry run, so Tuesday reuses it
  assert.deepEqual(sampled, [id(1n, 40n), id(1n, 41n), id(1n, 41n)]);
});

test('no ready day and no auction leaves only the drip', async () => {
  const logger = memoryLogger();
  const send = dryRunTxSender(logger);
  const target = testnet([round(1n, 40n, NOW - 60n)], MON + 2n);
  const oracle = viemRiskOracle(target, send, oracleAddress, mirrorAddress);
  const seats = fakeSeat();
  const runTick = createRunTick({
    oracle,
    factory: { baskets: async () => [basket] },
    seats,
    clock: chainClock(target),
    logger,
    mirrorFeeds: async () => [],
    sampleReadyDays: async () => assert.fail('no day is ready'),
    settleAuctions: createSettleAuctions({ seats, logger }),
    dripRent: createDripRent({ seats, logger }),
  });
  const report = await runTick();
  assert.deepEqual(report.duties, [{ kind: 'drip', basket }]);
  assert.deepEqual(seats.calls, [`drip ${basket}`]);
});
