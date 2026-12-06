export const HOOK_ITEMS = [
  { id: 'beforeInitialize', label: 'beforeInitialize', body: 'Pool creation. The opening price is checked against the basket value from fresh feeds. It anchors only the opening price.' },
  { id: 'beforeLiquidity', label: 'beforeAddLiquidity + beforeRemoveLiquidity', body: 'Before a position joins or leaves, the rent accrued so far is paid to the liquidity in range. Exits never revert, so LPs can always leave.' },
  { id: 'beforeSwap', label: 'beforeSwap', body: 'Swaps halt while frozen, and LP exits still work. Otherwise accrued rent is paid, then this swap gets its fee: the grade fee, or zero while a seat holder is seated.' },
  { id: 'afterSwap', label: 'afterSwap + return delta', body: 'While a seat holder is seated, the grade fee is taken from the swapper and booked as claimable fees for the seat holder.' },
] as const;
