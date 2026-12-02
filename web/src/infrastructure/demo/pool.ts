import type { PoolPort } from '../../application/ports/pool';
import { BASKET, POOL_ID, TECH, USDG, navOfSnapshot } from './basket';
import type { DemoEngine } from './engine';

const TICK_SPACING = 60;
const LIQUIDITY = 5_000_000_000_000_000n;
const Q48 = 2 ** 48;

// shortcut: float price math, fine for a display-only demo pool
export function createDemoPool(engine: DemoEngine): PoolPort {
  return {
    capability: () => 'preview',
    readPool: async () => {
      const price = (Number(navOfSnapshot(engine.snapshot())) / 1e18) * 1e-12;
      return {
        basket: BASKET,
        poolId: POOL_ID,
        currencies: [TECH, USDG],
        tickSpacing: TICK_SPACING,
        sqrtPriceX96: BigInt(Math.round(Math.sqrt(price) * Q48)) * 2n ** 48n,
        tick: Math.floor(Math.log(price) / Math.log(1.0001)),
        liquidity: LIQUIDITY,
      };
    },
    addLiquidity: async () => ({ kind: 'simulated' }),
    removeLiquidity: async () => ({ kind: 'simulated' }),
    mintedPosition: async () => null,
    readPositions: async () => [],
  };
}
