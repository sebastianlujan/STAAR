import type { Address, PublicClient } from 'viem';
import type { BasketFactory } from '../../application/ports/protocol.ts';
import { basketFactoryAbi, starrHookAbi } from '../abis.ts';

/** The singletons the hook was deployed with, so the deployment file only names the hook. */
export const readHookWiring = async (client: PublicClient, hook: Address) => {
  const read = { address: hook, abi: starrHookAbi } as const;
  const [oracle, seats, factory] = await Promise.all([
    client.readContract({ ...read, functionName: 'RISK_READER' }),
    client.readContract({ ...read, functionName: 'SEATS' }),
    client.readContract({ ...read, functionName: 'REGISTRY' }),
  ]);
  return { oracle, seats, factory };
};

export const viemBasketFactory = (client: PublicClient, address: Address): BasketFactory => {
  const read = { address, abi: basketFactoryAbi } as const;
  return {
    baskets: async () => {
      const count = await client.readContract({ ...read, functionName: 'basketCount' });
      return Promise.all(
        Array.from({ length: Number(count) }, (_, i) =>
          client.readContract({ ...read, functionName: 'basketAt', args: [BigInt(i)] }),
        ),
      );
    },
  };
};
