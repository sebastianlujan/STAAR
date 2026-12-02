export type ProtocolAction = {
  id: string;
  role: string;
  title: string;
  does: string;
  money: string;
  call: string;
  app: { href: string; label: string } | null;
};

const README = 'https://github.com/sebastianlujan/STAAR/blob/develop/docs/frontend.md';

export const PROTOCOL_ACTIONS: readonly ProtocolAction[] = [
  {
    id: 'trade',
    role: 'Investor',
    title: 'Buy and sell',
    does: "Swap BASKET and USDG on the basket's own Uniswap v4 pool.",
    money: 'You pay the grade fee, 0.01% to 0.15% by grade. Calibrated (LVR study).',
    call: 'UniversalRouter.execute',
    app: { href: '/app', label: 'Trade in the app' },
  },
  {
    id: 'mint',
    role: 'Investor',
    title: 'Mint and redeem',
    does: 'Put in the basket legs in kind to mint shares, or burn shares to take the legs back, at NAV.',
    money: 'No swap fee. Redeeming works while the pool is frozen.',
    call: 'vault.mint, vault.redeem',
    app: { href: '/app', label: 'Mint in the app' },
  },
  {
    id: 'liquidity',
    role: 'LP',
    title: 'Provide liquidity',
    does: 'Make the market in the BASKET/USDG pool and exit at any time, even while it is frozen.',
    money: 'Unseated, you earn the grade fee. Seated, you earn the seat rent instead.',
    call: 'PositionManager.modifyLiquidities',
    app: { href: '/app/earn', label: 'Add or remove liquidity' },
  },
  {
    id: 'curate',
    role: 'Curator',
    title: 'Curate',
    does: "Bid for a basket's 1-day fee-rights seat. Creating a basket through the factory is not in the app yet.",
    money: 'You pay rent to LPs and earn the whole grade fee while seated.',
    call: 'factory.createBasket, seat.bid',
    app: { href: '/app/curate', label: 'See the fee-rights seat' },
  },
  {
    id: 'keep',
    role: 'Anyone',
    title: 'Keep it fresh',
    does: 'Sample the oracle, poke the grade and drip rent so the grade never goes stale.',
    money: 'Dripping tips the caller a small part of the rent.',
    call: 'oracle.sample, oracle.poke, seat.drip',
    app: { href: '/app/protocol', label: 'Call the keeper functions' },
  },
  {
    id: 'integrate',
    role: 'Builder',
    title: 'Integrate',
    does: "Read a basket's grade and freeze flag from the oracle in your own contract or app.",
    money: 'A free read.',
    call: 'oracle.riskOf(basket)',
    app: { href: README, label: 'Read the integration contract' },
  },
];
