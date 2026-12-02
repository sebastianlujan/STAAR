import { feeBarsOf, feeReasonOf, legSharesOf, type FeeBar, type FeeReason } from '../../domain/explain';
import { gradeViewOf } from '../../domain/grade';
import type { Address } from '../../domain/types';
import type { Watch } from '../ports/capability';
import type { Ports } from '../ports/ports';
import type { RiskSnapshot } from '../ports/risk';

export type ExplainerView = {
  legs: { token: Address; weight: number; share: number | null }[];
  reason: FeeReason | null;
  samples: number;
  bars: FeeBar[];
};

export const explainerViewOf = (s: RiskSnapshot): ExplainerView => ({
  legs: legSharesOf(s.legs, s.marketVariance).map(({ leg, weight, share }) => ({ token: leg.token, weight, share })),
  reason: feeReasonOf(s.sigma),
  samples: s.marketSamples,
  bars: feeBarsOf(s.fees, gradeViewOf(s.stored)),
});

export const watchBasketExplainer =
  ({ risk }: Pick<Ports, 'risk'>, basket: Address): Watch<ExplainerView> =>
  (onValue, onError) =>
    risk.watchRisk(basket)((snapshot) => onValue(explainerViewOf(snapshot)), onError);
