import type { Address, PublicClient } from 'viem';
import type { SeatAuction } from '../../application/ports/protocol.ts';
import { seatAuctionAbi } from '../abis.ts';
import type { TxSender } from './tx-sender.ts';

export const viemSeatAuction = (client: PublicClient, send: TxSender, address: Address): SeatAuction => {
  const read = { address, abi: seatAuctionAbi } as const;
  return {
    auction: async (basket) => {
      const { bidder, end } = await client.readContract({ ...read, functionName: 'auction', args: [basket] });
      return { bidder, end: BigInt(end) };
    },
    settle: (basket) => send({ ...read, functionName: 'settle', args: [basket] }),
    drip: (basket) => send({ ...read, functionName: 'drip', args: [basket] }),
  };
};
