import type { MarketDataPort } from '../../application/ports/marketData';
import type { RiskPort } from '../../application/ports/risk';
import type { ShortMarketPort } from '../../application/ports/shortMarket';
import { feeOf } from '../../domain/fee';
import { shortPreview } from '../../domain/short';
import type { Wad } from '../../domain/types';

type Deps = { risk: RiskPort; marketData: MarketDataPort };

const USDG_UNITS = 1e6;
const WAD_UNITS = 1e18;
const toWad = (value: number): Wad => BigInt(Math.round(value * 1e9)) * 10n ** 9n;

export function createPreviewShortMarket({ risk, marketData }: Deps): ShortMarketPort {
  return {
    capability: () => 'preview',
    async quoteOpen(basket, collateral, size) {
      const [{ onchain, fees }, { navWad }] = await Promise.all([risk.readRisk(basket), marketData.readNav(basket)]);
      const entryNav = navWad ?? 0n;
      const terms = shortPreview({
        notch: onchain.notch,
        collateral: Number(collateral) / USDG_UNITS,
        size: Number(size) / WAD_UNITS,
        entryNav: Number(entryNav) / WAD_UNITS,
        move: 0,
        days: 0,
      });
      return {
        borrowRateApr: terms.borrowApr,
        maxLtv: terms.maxLtv,
        entryNav,
        liquidationNav: toWad(terms.liquidationNav ?? 0),
        gradeFee: feeOf(fees, onchain.notch),
      };
    },
    open: async () => ({ kind: 'unavailable' }),
    close: async () => ({ kind: 'unavailable' }),
    positions: async () => [],
  };
}
