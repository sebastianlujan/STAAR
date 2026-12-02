import { parseArgs } from 'node:util';
import { createPublicClient, createWalletClient, http, type Address, type Chain, type PublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { FeedSource, MirrorPair } from '../../application/ports/feeds.ts';
import { createCheckFeeds, type FeedCheck } from '../../application/use-cases/check-feeds.ts';
import { createDripRent, createSettleAuctions } from '../../application/use-cases/maintenance.ts';
import { createMirrorFeeds } from '../../application/use-cases/mirror-feeds.ts';
import { createRunTick } from '../../application/use-cases/run-tick.ts';
import { createSampleReadyDays } from '../../application/use-cases/sample-ready-days.ts';
import { sourceChains, targetChain } from '../../infrastructure/chains.ts';
import { loadDeployment, parseEnv, type Deployment, type Env } from '../../infrastructure/config.ts';
import { FEED_CATALOG, type FeedEntry } from '../../infrastructure/feeds.ts';
import { chainlinkFeedSource, mirrorFeedSource } from '../../infrastructure/adapters/feed-source.ts';
import { mirrorAggregatorWriter } from '../../infrastructure/adapters/mirror-writer.ts';
import { viemRiskOracle } from '../../infrastructure/adapters/risk-oracle.ts';
import { chainClock, consoleLogger, systemClock } from '../../infrastructure/adapters/runtime.ts';
import { viemSeatAuction } from '../../infrastructure/adapters/seat-auction.ts';
import { readHookWiring, viemBasketFactory } from '../../infrastructure/adapters/starr-hook.ts';
import { dryRunTxSender, viemTxSender, type TxSender } from '../../infrastructure/adapters/tx-sender.ts';
import { formatFeedChecks } from './format.ts';

const logger = consoleLogger;

const publicClient = (chain: Chain, url: string | undefined): PublicClient =>
  createPublicClient({ chain, transport: http(url) }) as PublicClient;

const sourceClients = (env: Env) => ({
  robinhood: publicClient(sourceChains.robinhood, env.ROBINHOOD_RPC_URL),
  ethereum: publicClient(sourceChains.ethereum, env.ETHEREUM_RPC_URL),
});

const catalogSource = (clients: ReturnType<typeof sourceClients>, entry: FeedEntry): FeedSource =>
  chainlinkFeedSource(clients[entry.chain], entry.address);

const txSender = (env: Env, target: PublicClient, dryRun: boolean): TxSender => {
  if (dryRun) return dryRunTxSender(logger);
  if (env.KEEPER_PRIVATE_KEY === undefined) throw new Error('KEEPER_PRIVATE_KEY is required unless --dry-run');
  const account = privateKeyToAccount(env.KEEPER_PRIVATE_KEY);
  const transport = http(env.ROBINHOOD_TESTNET_RPC_URL);
  logger.info('keeper account', { address: account.address });
  return viemTxSender(target, createWalletClient({ account, chain: targetChain, transport }), logger);
};

const compose = (env: Env, deployment: Deployment, dryRun: boolean) => {
  const target = publicClient(targetChain, env.ROBINHOOD_TESTNET_RPC_URL);
  const send = txSender(env, target, dryRun);
  const clock = chainClock(target);
  const sources = sourceClients(env);
  const pairs: MirrorPair[] = deployment.mirrors.map(({ source, mirror }) => ({
    name: source,
    source: catalogSource(sources, FEED_CATALOG[source]),
    mirror: mirrorAggregatorWriter(target, send, mirror),
  }));
  const mirrors = new Set<Address>(deployment.mirrors.map(({ mirror }) => mirror));
  const mirrorFeeds = createMirrorFeeds({
    pairs,
    clock,
    logger,
    seedDays: BigInt(env.KEEPER_SEED_DAYS),
    batchSize: env.KEEPER_BATCH_SIZE,
  });
  // the hook is read only for a tick: mirror runs between the testnet phases, before the hook exists
  const runTick = async () => {
    const wiring = await readHookWiring(target, deployment.hook);
    const oracle = viemRiskOracle(target, send, wiring.oracle, deployment.marketFeed);
    const seats = viemSeatAuction(target, send, wiring.seats);
    return createRunTick({
      oracle,
      factory: viemBasketFactory(target, wiring.factory),
      seats,
      clock,
      logger,
      mirrorFeeds,
      sampleReadyDays: createSampleReadyDays({
        oracle,
        feedSource: (feed) => (mirrors.has(feed) ? mirrorFeedSource : chainlinkFeedSource)(target, feed),
        clock,
        logger,
        maxDays: env.KEEPER_MAX_DAYS,
      }),
      settleAuctions: createSettleAuctions({ seats, logger }),
      dripRent: createDripRent({ seats, logger }),
    })();
  };
  return { mirrorFeeds, runTick };
};

const checkFeeds = async (env: Env): Promise<FeedCheck[]> => {
  const clients = sourceClients(env);
  const feeds = new Map(Object.entries(FEED_CATALOG).map(([key, entry]) => [key, catalogSource(clients, entry)]));
  return createCheckFeeds({ feeds, clock: systemClock })();
};

const run = async (): Promise<number> => {
  // pnpm forwards a literal -- that would turn --dry-run into a positional
  const args = process.argv.slice(2).filter((arg) => arg !== '--');
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { 'dry-run': { type: 'boolean' } } });
  const [command] = positionals;
  const dryRun = values['dry-run'] === true;
  const env = parseEnv(process.env);
  if (command === 'check-feeds') {
    const checks = await checkFeeds(env);
    console.log(formatFeedChecks(checks));
    return checks.every((check) => check.ok) ? 0 : 1;
  }
  if (command !== 'tick' && command !== 'mirror') throw new Error('usage: main.ts <tick|mirror|check-feeds> [--dry-run]');
  const keeper = compose(env, await loadDeployment(env.KEEPER_DEPLOYMENT), dryRun);
  if (command === 'mirror') {
    await keeper.mirrorFeeds();
    return 0;
  }
  const report = await keeper.runTick();
  logger.info('tick done', { sampledDays: report.sampledDays.length, failures: report.failures.length });
  return report.failures.length === 0 ? 0 : 1;
};

run().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    logger.warn('keeper failed', { error: error instanceof Error ? error.message : String(error) });
    process.exitCode = 1;
  },
);
