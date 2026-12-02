import type { NavView } from '../../application/use-cases/watchBasketNav';
import type { RiskView } from '../../application/use-cases/riskView';
import { directionOf, formatChange, formatFee, formatRemaining, formatUsd } from '../format';
import type { BasketHeaderProps } from '../ui/organisms/BasketHeader';

export const basketHeaderProps = (nav: NavView, risk: RiskView): BasketHeaderProps => ({
  symbol: nav.symbol,
  nav: formatUsd(nav.navWad),
  change: formatChange(nav.changeWad),
  direction: directionOf(nav.changeWad),
  state: risk.freeze.state,
  grade: risk.grade,
  ageSeconds: nav.ageSeconds,
  marketOpen: nav.marketOpen,
  pending: risk.pending && {
    letter: risk.pending.letter,
    percent: formatFee(risk.pending.feePips),
    remaining: formatRemaining(risk.pending.remaining),
    estimate: risk.pending.estimate,
  },
});
