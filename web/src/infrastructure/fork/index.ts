import type { FactoryPort } from '../../application/ports/factory';
import type { MarketDataPort } from '../../application/ports/marketData';
import type { PoolPort } from '../../application/ports/pool';
import type { Watch } from '../../application/ports/capability';
import type { RiskPort } from '../../application/ports/risk';
import type { SeatPort } from '../../application/ports/seat';
import type { TradePort } from '../../application/ports/trade';
import type { WalletPort } from '../../application/ports/wallet';
import type { Transport } from 'viem';
import type { ForkConfig } from '../config';
import { createForkBlockTicker, type Health } from './blockTicker';
import { createForkFactory } from './factory';
import { createForkClient, forkTransport } from './client';
import { createForkMarketData } from './marketData';
import { createForkPool } from './pool';
import { createPoolKeys } from './poolKey';
import { createForkRisk } from './risk';
import { createRoundCache } from './rounds';
import { createForkSeat } from './seat';
import { createForkSnapshot } from './snapshot';
import { createForkStorage } from './storage';
import { createTokenReader } from './token';
import { createForkTrade } from './trade';
import { createForkWallet, type Eip1193 } from './wallet';

export type ForkAdapters = {
  ports: { marketData: MarketDataPort; risk: RiskPort; pool: PoolPort; seat: SeatPort; trade: TradePort; factory: FactoryPort };
  wallet: WalletPort;
  watchHealth: Watch<Health>;
  dispose: () => void;
};

export type ForkBrowser = { origin: string; fetch: typeof fetch; ethereum: Eip1193 | undefined; initialHealth?: Health };

// every port takes the basket per call; isComplete guarantees all baskets share this one hook and seat
export function createForkAdapters(config: ForkConfig, { origin, fetch, ethereum, initialHealth }: ForkBrowser, transport: Transport = forkTransport(config.rpc, origin)): ForkAdapters {
  const [first] = config.baskets;
  if (first === undefined) throw new Error('config lists no basket');
  const { hook, seat } = first;
  const client = createForkClient(transport);
  const ticker = createForkBlockTicker({ client, initialHealth });
  const snapshot = createForkSnapshot({ client, hook, oracle: config.oracle });
  const storage = createForkStorage({ client, oracle: config.oracle, seat });
  const keys = createPoolKeys(client, hook, config.baskets);
  const tokenOf = createTokenReader(client);
  const { stateView, v4Quoter, poolManager, positionManager, universalRouter, permit2 } = config.periphery;
  const wallet = createForkWallet({
    provider: ethereum,
    chain: { chainId: config.chainId, chainName: config.chainName, rpcUrl: new URL(config.rpc, origin).href },
    client,
    fetch,
    faucetUrl: new URL('/faucet', origin).href,
  });
  return {
    ports: {
      marketData: createForkMarketData({ client, config, snapshot, ticker, rounds: createRoundCache() }),
      risk: createForkRisk({ snapshot, storage, ticker, wallet, oracle: config.oracle }),
      pool: createForkPool({ client, stateView, positionManager, permit2, wallet, keys, tokenOf }),
      seat: createForkSeat({ client, seat, poolManager, wallet, keys, storage, ticker }),
      factory: createForkFactory({ client, wallet, factory: config.factory, oracle: config.oracle, hook, poolManager }),
      trade: createForkTrade({ claimDeployed: true, client, quoter: v4Quoter, stateView, router: universalRouter, permit2, wallet, keys, tokenOf }),
    },
    wallet,
    watchHealth: ticker.watchHealth,
    dispose: wallet.dispose,
  };
}
