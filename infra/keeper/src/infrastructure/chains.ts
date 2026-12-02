import { mainnet, robinhood, robinhoodTestnet } from 'viem/chains';

export const sourceChains = { robinhood, ethereum: mainnet } as const;

export { robinhoodTestnet as targetChain };
