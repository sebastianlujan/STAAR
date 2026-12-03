import type { ListedAsset } from '../../domain/create';
import type { Address, BasketRef, Wad } from '../../domain/types';
import type { Capable, TxResult } from './capability';
import type { TxProgress } from './wallet';

export interface FactoryPort extends Capable<'create'> {
  // the oracle registry: the only tokens a basket may hold
  listAssets(): Promise<readonly ListedAsset[]>;
  // create at a salt that sorts the basket below the quote, initialize its pool at NAV, then poke its grade
  createBasket(legs: readonly Address[], units: readonly Wad[], name: string, symbol: string, onState?: TxProgress): Promise<TxResult>;
  // baskets simulated this session; the fork lists real ones on the shelf instead
  simulated(): readonly BasketRef[];
}
