import type { Address, PublicClient } from 'viem';
import type { FeedMirror } from '../../application/ports/feeds.ts';
import { mirrorAggregatorAbi } from '../abis.ts';
import type { TxSender } from './tx-sender.ts';

export const mirrorAggregatorWriter = (client: PublicClient, send: TxSender, address: Address): FeedMirror => ({
  address,
  latestId: () => client.readContract({ address, abi: mirrorAggregatorAbi, functionName: 'latestRoundId' }),
  setRounds: (rounds) =>
    send({
      address,
      abi: mirrorAggregatorAbi,
      functionName: 'setRounds',
      args: [rounds.map((r) => r.id), rounds.map((r) => r.answer), rounds.map((r) => r.updatedAt)],
    }),
});
