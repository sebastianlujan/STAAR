import type { PoolQuote, SwapRequest, TradePort } from '../../application/ports/trade';
import { WAD } from '../../domain/wad';
import { TECH, USDG, navOfSnapshot } from './basket';
import type { DemoEngine } from './engine';

const VIRTUAL_USDG = 5_000_000n * 10n ** 6n;
const USDG_TO_WAD = 10n ** 12n;
const DEMO_BALANCE = 25n * WAD;

export function createDemoTrade(engine: DemoEngine): TradePort {
  const quote = ({ side, amountIn }: SwapRequest): PoolQuote => {
    const reserveUsdg = VIRTUAL_USDG;
    const reserveBasket = (reserveUsdg * USDG_TO_WAD * WAD) / navOfSnapshot(engine.snapshot());
    const [reserveIn, reserveOut] = side === 'buy' ? [reserveUsdg, reserveBasket] : [reserveBasket, reserveUsdg];
    return {
      amountIn,
      amountOut: (amountIn * reserveOut) / (reserveIn + amountIn),
      spotAmountOut: (amountIn * reserveOut) / reserveIn,
      tokenIn: side === 'buy' ? USDG : TECH,
      tokenOut: side === 'buy' ? TECH : USDG,
      venue: 'simulated',
    };
  };
  return {
    capability: (feature) => (feature === 'long' ? 'live' : 'preview'),
    quote: async (request) => quote(request),
    swap: async () => ({ kind: 'simulated' }),
    mint: async () => ({ kind: 'unavailable' }),
    redeem: async () => ({ kind: 'unavailable' }),
    claimOwed: async () => ({ kind: 'unavailable' }),
    owedOf: async () => 0n,
    // a fixed demo holding so the portfolio has something to show; the page labels it demo data
    balanceOf: async () => DEMO_BALANCE,
  };
}
