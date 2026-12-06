import type { ChartPoint } from '../../../application/use-cases/getBasketHistory';
import type { NavView } from '../../../application/use-cases/watchBasketNav';
import type { RiskView } from '../../../application/use-cases/riskView';
import { basketInfoOf } from '../../../domain/basketInfo';
import { feeText } from '../../../domain/fee';
import { directionOf, formatChange, formatRemaining, formatUsd } from '../../format';
import type { BasketHeaderProps } from '../../ui/organisms/basket/BasketHeader/BasketHeader';
import { isFrozen } from '../shared/ticketView';

export type Scrub = { point: ChartPoint; range: string };

export const DAY_LABEL = '1D';

export const basketHeaderProps = (nav: NavView, risk: RiskView, scrub: Scrub | null = null): BasketHeaderProps => {
  const change = scrub ? scrub.point.changeWad : nav.changeWad;
  return {
    symbol: nav.symbol,
    about: basketInfoOf(nav.symbol),
    nav: formatUsd(scrub ? scrub.point.navWad : nav.navWad),
    change: formatChange(change),
    changeLabel: scrub ? scrub.range : DAY_LABEL,
    direction: directionOf(change),
    state: risk.freeze.state,
    grade: risk.grade,
    fee: feeText(risk.feePips),
    swapsOpen: !isFrozen(risk.freeze),
    ageSeconds: nav.ageSeconds,
    marketOpen: nav.marketOpen,
    pending: risk.pending && {
      letter: risk.pending.letter,
      percent: feeText(risk.pending.feePips),
      remaining: formatRemaining(risk.pending.remaining),
      estimate: risk.pending.estimate,
    },
  };
};
