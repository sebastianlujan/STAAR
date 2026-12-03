import type { PoolQuote, SwapRequest, TradePort } from '../../application/ports/trade';
import { WAD } from '../../domain/wad';
import { USDG, demoBasketOf, navOfSnapshot } from './basket';
import type { DemoEngine } from './engine';

const VIRTUAL_USDG = 5_000_000n * 10n ** 6n;
const USDG_TO_WAD = 10n ** 12n;
const DEMO_BALANCE = 25n * WAD;
const DEMO_USDG = 2_500n * 10n ** 6n;

export function createDemoTrade(engine: DemoEngine): TradePort {
  const quote = ({ basket, side, amountIn }: SwapRequest): PoolQuote => {
    const ref = demoBasketOf(basket);
    const reserveUsdg = VIRTUAL_USDG;
    const reserveBasket = (reserveUsdg * USDG_TO_WAD * WAD) / navOfSnapshot(engine.snapshot(), ref);
    const [reserveIn, reserveOut] = side === 'buy' ? [reserveUsdg, reserveBasket] : [reserveBasket, reserveUsdg];
    return {
      amountIn,
      amountOut: (amountIn * reserveOut) / (reserveIn + amountIn),
      spotAmountOut: (amountIn * reserveOut) / reserveIn,
      tokenIn: side === 'buy' ? USDG : ref.token,
      tokenOut: side === 'buy' ? ref.token : USDG,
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
    balanceOf: async (token) => (token === USDG.address ? DEMO_USDG : DEMO_BALANCE),
  };
}
