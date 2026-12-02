import { BaseError, ContractFunctionRevertedError, type Address, type PublicClient } from 'viem';
import type { FeedSource } from '../../application/ports/feeds.ts';
import { FIRST_ROUND, type Round } from '../../domain/round.ts';
import { aggregatorV3Abi, mirrorAggregatorAbi } from '../abis.ts';

type RoundData = readonly [bigint, bigint, bigint, bigint, bigint];

const toRound = ([id, answer, , updatedAt]: RoundData): Round | null =>
  updatedAt === 0n ? null : { id, answer, updatedAt };

const isRevert = (error: unknown): boolean =>
  error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionRevertedError) !== null;

export const chainlinkFeedSource = (client: PublicClient, address: Address): FeedSource => ({
  description: () => client.readContract({ address, abi: aggregatorV3Abi, functionName: 'description' }),
  latestRound: async () => {
    const round = toRound(await client.readContract({ address, abi: aggregatorV3Abi, functionName: 'latestRoundData' }));
    if (round === null) throw new Error(`feed ${address} has no rounds`);
    return round;
  },
  // Only a revert means a missing round; a network failure must not look like one
  round: async (id) => {
    try {
      return toRound(await client.readContract({ address, abi: aggregatorV3Abi, functionName: 'getRoundData', args: [id] }));
    } catch (error) {
      if (isRevert(error)) return null;
      throw error;
    }
  },
  firstRound: async () => FIRST_ROUND,
});

// A mirror holds only the backfilled window, so its history starts at the first round written
export const mirrorFeedSource = (client: PublicClient, address: Address): FeedSource => ({
  ...chainlinkFeedSource(client, address),
  firstRound: () => client.readContract({ address, abi: mirrorAggregatorAbi, functionName: 'firstRoundId' }),
});
