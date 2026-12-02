import type { Notch } from './types';

export type ShortTerms = { label: 'Illustrative'; maxLtv: number; borrowApr: number };
export type ShortInput = { notch: Notch; collateral: number; size: number; entryNav: number; move: number; days: number };
export type ShortPreview = ShortTerms & {
  ltv: number | null;
  openable: boolean;
  liquidationNav: number | null;
  borrowCost: number;
  pnlIfDown: number;
  pnlIfUp: number;
};

// Placeholder: no short market exists, these curves are not protocol behaviour
export const illustrativeShortTerms = (notch: Notch): ShortTerms => ({
  label: 'Illustrative',
  maxLtv: (7_000 - 300 * notch) / 10_000,
  borrowApr: (400 + 100 * notch) / 10_000,
});

export function shortPreview({ notch, collateral, size, entryNav, move, days }: ShortInput): ShortPreview {
  const terms = illustrativeShortTerms(notch);
  const sized = collateral > 0 && size > 0;
  const ltv = collateral > 0 ? (size * entryNav) / collateral : null;
  const borrowCost = (size * entryNav * terms.borrowApr * days) / 365;
  return {
    ...terms,
    ltv,
    openable: sized && ltv !== null && ltv <= terms.maxLtv,
    liquidationNav: sized ? (terms.maxLtv * collateral) / size : null,
    borrowCost,
    pnlIfDown: size * entryNav * move - borrowCost,
    pnlIfUp: -size * entryNav * move - borrowCost,
  };
}
