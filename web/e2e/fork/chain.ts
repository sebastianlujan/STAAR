import { createPublicClient, erc20Abi, http, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

export type ForkBasket = { symbol: string; vault: Address; hook: Address; seat: Address };
export type ForkConfig = {
  chainId: number;
  tokens: { USDG: Address; legs: { symbol: string; address: Address }[] };
  oracle: Address;
  baskets: ForkBasket[];
  factory: Address;
  periphery: { permit2: Address; positionManager: Address; stateView: Address };
};

export const forkOrigin = (): string => (process.env.STARR_E2E_FORK_ORIGIN ?? '').replace(/\/$/, '');

export const testAccount = () => privateKeyToAccount(process.env.STARR_E2E_KEY as Hex);

export const rpc = () => createPublicClient({ transport: http(`${forkOrigin()}/rpc`) });

export async function readConfig(): Promise<ForkConfig> {
  const response = await fetch(`${forkOrigin()}/config.json`);
  if (!response.ok) throw new Error(`config.json ${response.status}`);
  return (await response.json()) as ForkConfig;
}

export const basketOf = (config: ForkConfig, symbol: string): ForkBasket => {
  const basket = config.baskets.find((b) => b.symbol === symbol);
  if (!basket) throw new Error(`${symbol} is not in config.json`);
  return basket;
};

export const legAddress = (config: ForkConfig, symbol: string): Address => {
  const leg = config.tokens.legs.find((l) => l.symbol === symbol);
  if (!leg) throw new Error(`leg ${symbol} is not in config.json`);
  return leg.address;
};

export const tokenBalance = (token: Address, owner: Address): Promise<bigint> => rpc().readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [owner] });
