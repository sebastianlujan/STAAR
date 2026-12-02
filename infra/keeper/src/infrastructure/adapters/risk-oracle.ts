import { BaseError, ContractFunctionRevertedError, type Address, type PublicClient } from 'viem';
import type { RiskOracle } from '../../application/ports/protocol.ts';
import { riskOracleAbi } from '../abis.ts';
import type { TxSender } from './tx-sender.ts';

const isNoDayReady = (error: unknown): boolean =>
  error instanceof BaseError &&
  error.walk(
    (cause) => cause instanceof ContractFunctionRevertedError && cause.data?.errorName === 'StarrRiskOracle_NoDayReady',
  ) !== null;

// The oracle keeps its market feed internal, so the deployment file supplies it
export const viemRiskOracle = (
  client: PublicClient,
  send: TxSender,
  address: Address,
  marketFeed: Address,
): RiskOracle => {
  const read = { address, abi: riskOracleAbi } as const;
  return {
    nextDay: async () => {
      try {
        return BigInt(await client.readContract({ ...read, functionName: 'nextDay' }));
      } catch (error) {
        if (isNoDayReady(error)) return null;
        throw error;
      }
    },
    hintFeeds: async () => {
      const tokens = await client.readContract({ ...read, functionName: 'assets' });
      const feeds = await Promise.all(tokens.map((token) => client.readContract({ ...read, functionName: 'feedOf', args: [token] })));
      return [marketFeed, ...feeds];
    },
    lastRounds: async ([, ...assetFeeds]) => {
      const market = await client.readContract({ ...read, functionName: 'marketState' });
      const assets = await Promise.all(
        assetFeeds.map((feed) => client.readContract({ ...read, functionName: 'assetState', args: [feed] })),
      );
      return [market.lastRound, ...assets.map((state) => state.lastRound)];
    },
    sample: (hints) => send({ ...read, functionName: 'sample', args: [hints] }),
  };
};
