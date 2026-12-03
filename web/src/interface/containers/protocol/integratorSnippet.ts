import type { Address } from '../../../domain/types';

export const riskOfSnippet = (oracle: Address, basket: Address): string => `import { createPublicClient, http, parseAbi } from 'viem';

const client = createPublicClient({ transport: http('YOUR_RPC_URL') });

const [notch, frozen] = await client.readContract({
  address: '${oracle}',
  abi: parseAbi(['function riskOf(address basket) view returns (uint8 notch, bool frozen)']),
  functionName: 'riskOf',
  args: ['${basket}'],
});
`;
