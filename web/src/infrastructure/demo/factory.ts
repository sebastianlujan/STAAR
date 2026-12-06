import type { FactoryPort } from '../../application/ports/factory';
import type { ListedAsset } from '../../domain/create';
import type { Address, BasketRef } from '../../domain/types';
import { legToken, priceWadOf } from './basket';
import type { DemoEngine } from './engine';
import { ALL_LEGS, MARKET_LEG } from './market';

// no chain and no transactions: a create only joins this session's list, labelled simulated
export function createDemoFactory(engine: DemoEngine): FactoryPort {
  const created: BasketRef[] = [];
  const listed = (): ListedAsset[] =>
    ALL_LEGS.filter((leg) => leg !== MARKET_LEG).map((leg) => ({ token: legToken(leg), priceWad: priceWadOf(engine.snapshot(), leg) }));

  return {
    capability: () => 'live',
    listAssets: async () => listed(),
    async createBasket(legs, units, _name, symbol) {
      const tokens = listed().map((asset) => asset.token);
      const address: Address = `0x${(0xc01 + created.length).toString(16).padStart(40, '0')}`;
      created.push({ address, symbol, legs: legs.flatMap((leg, i) => tokens.filter((t) => t.address === leg.toLowerCase()).map((token) => ({ token, units: units[i] ?? 0n }))) });
      return { kind: 'simulated' };
    },
    simulated: () => created,
  };
}
