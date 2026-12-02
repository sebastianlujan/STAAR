export const FAQ_ITEMS = [
  { id: 'what', q: 'What is STARR?', a: 'A basket DEX protocol on Uniswap v4 hooks, on Robinhood Chain. Each basket is an ownerless ERC-20 backed in kind by fixed units of tokenized stocks, with its own USDG pool. One onchain risk grade prices the market.' },
  { id: 'buy', q: 'Can I buy a basket today?', a: 'Yes, on the fork: swap USDG for the basket token on its pool, or mint it in kind through the vault. It is a research prototype on a fork, not a live mainnet.' },
  { id: 'price', q: 'How is a basket priced?', a: 'By its risk grade. The grade sets the pool swap fee, from 0.01% to 0.15%, Calibrated (LVR study), and the rent floor for the seat, from 10 to 150 USDG a day. A worse grade applies at once; a better one takes 5 days.' },
  { id: 'lp', q: 'Can liquidity providers always leave?', a: 'Yes. Liquidity hooks only settle rent and never block an exit, so LPs can remove liquidity even while the pool is frozen.' },
  { id: 'leverage', q: 'Is there leverage or shorting?', a: 'No. A basket is a plain token backed by the stocks it holds. You buy it, hold it and sell it.' },
  { id: 'audit', q: 'Is it audited or live on mainnet?', a: 'No. STARR is not audited and is not live on mainnet. Fees are not final. Nothing here is investment advice, and no yield is guaranteed.' },
] as const;
