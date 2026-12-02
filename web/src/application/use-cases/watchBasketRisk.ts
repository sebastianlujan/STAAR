import type { Address } from '../../domain/types';
import type { Watch } from '../ports/capability';
import type { Ports } from '../ports/ports';
import { riskViewOf, type RiskView } from './riskView';

export const watchBasketRisk =
  ({ risk }: Pick<Ports, 'risk'>, basket: Address): Watch<RiskView> =>
  (onValue, onError) =>
    risk.watchRisk(basket)((snapshot) => onValue(riskViewOf(snapshot)), onError);
