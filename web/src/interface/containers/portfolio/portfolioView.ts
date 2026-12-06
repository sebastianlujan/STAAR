import type { WalletState } from '../../../application/ports/wallet';
import type { Collectable, Holding, Portfolio } from '../../../application/use-cases/listPortfolio';
import { formatAmount } from '../../../domain/amount';
import type { Address } from '../../../domain/types';
import type { DataSource } from '../../composition';
import type { HoldingRow } from '../../ui/organisms/portfolio/Portfolio/Portfolio';

// demo adapters ignore the owner, so any address reads the demo book
const DEMO_VIEWER: Address = '0x0000000000000000000000000000000000000000';
const SHARE_DECIMALS = 18;

export type Viewer = { kind: 'connect' } | { kind: 'demo' | 'wallet'; owner: Address };

export function viewerOf(source: DataSource, wallet: WalletState): Viewer {
  if (source.kind === 'demo') return { kind: 'demo', owner: DEMO_VIEWER };
  return wallet.kind === 'connected' && wallet.onForkChain ? { kind: 'wallet', owner: wallet.address } : { kind: 'connect' };
}

export const holdingRowOf = ({ basket, symbol, balance, value }: Holding): HoldingRow => ({
  key: basket,
  symbol,
  balance: `${formatAmount(balance, SHARE_DECIMALS, 4)} ${symbol}`,
  value: value ? `≈ ${formatAmount(value.amount, value.token.decimals, 2)} ${value.token.symbol} at the pool price` : 'No pool price right now',
  buyHref: `/app/b/${basket}?side=buy`,
  sellHref: `/app/b/${basket}?side=sell`,
});

export type CollectWrite = { kind: 'owed'; basket: Address; token: Address } | { kind: 'refund' } | { kind: 'fee'; token: Address; amount: bigint };
export type CollectRow = { key: string; action: string; detail: string; write: CollectWrite };

const money = ({ amount, token }: Collectable) => `${formatAmount(amount, token.decimals, 4)} ${token.symbol}`;

export function collectRowsOf({ owed, refund, feeClaims }: Portfolio): CollectRow[] {
  return [
    ...owed.map((leg): CollectRow => ({
      key: `owed:${leg.basket}:${leg.token.address}`,
      action: `Claim ${money(leg)}`,
      detail: `Held for you by the ${leg.symbol} vault after a redeem`,
      write: { kind: 'owed', basket: leg.basket, token: leg.token.address },
    })),
    ...(refund ? [{ key: 'refund', action: `Withdraw ${money(refund)}`, detail: 'Refund of an outbid seat bid', write: { kind: 'refund' } } satisfies CollectRow] : []),
    ...feeClaims.map((claim): CollectRow => ({
      key: `fee:${claim.token.address}`,
      action: `Claim ${money(claim)}`,
      detail: 'Fees earned while holding the seat',
      write: { kind: 'fee', token: claim.token.address, amount: claim.amount },
    })),
  ];
}

export const isEmptyPortfolio = (portfolio: Portfolio): boolean => (portfolio.cash ?? []).every((c) => c.amount === 0n) && (portfolio.escrow ?? []).every((c) => c.amount === 0n) && portfolio.holdings.length === 0 && portfolio.positions.length === 0 && collectRowsOf(portfolio).length === 0;

// compact suffixes (K, M) would still leak the magnitude, so they are masked with the digits
export const maskFigures = (text: string): string => text.replace(/\d[\d,.]*[KMBT]?/g, '•••');

export type CapitalPart = { label: string; amount: string; share: number };
export type Capital = { total: string; parts: readonly CapitalPart[]; note: string };

// Principal uses current pool price and excludes uncollected fees; it is not an execution quote.
export function capitalOf({ holdings, positions, owed, refund, feeClaims, cash = [], escrow = [] }: Portfolio): Capital {
  const token = cash[0]?.token ?? escrow[0]?.token ?? holdings.find((h) => h.value)?.value?.token ?? positions.find((group) => group.principal)?.principal?.token ?? refund?.token ?? null;
  if (token === null) return { total: 'Unknown', parts: [], note: 'No balance with a read price.' };
  const same = (t: { address: Address }) => t.address.toLowerCase() === token.address.toLowerCase();
  const sum = (items: readonly Collectable[]) => items.filter((c) => same(c.token)).reduce((total, c) => total + c.amount, 0n);
  const raw = [
    { label: 'Cash', amount: sum(cash) },
    { label: 'Basket holdings', amount: holdings.reduce((total, h) => total + (h.value && same(h.value.token) ? h.value.amount : 0n), 0n) },
    { label: 'LP positions', amount: sum(positions.flatMap((group) => group.principal ? [group.principal] : [])) },
    { label: 'Bid escrow', amount: sum(escrow) },
    { label: 'Outbid refund', amount: refund && same(refund.token) ? refund.amount : 0n },
    { label: 'Unclaimed fees', amount: sum(feeClaims) },
  ].filter((part) => part.amount > 0n);
  const total = raw.reduce((t, p) => t + p.amount, 0n);
  const unpriced = holdings.some((h) => !h.value) || positions.some((group) => !group.principal || !same(group.principal.token)) || owed.length > 0 || [...cash, ...escrow, ...feeClaims].some((c) => !same(c.token));
  const text = (amount: bigint) => `${formatAmount(amount, token.decimals, 2)} ${token.symbol}`;
  return {
    total: text(total),
    parts: raw.map((p) => ({ label: p.label, amount: text(p.amount), share: total === 0n ? 0 : Number((p.amount * 1000n) / total) / 10 })),
    note: unpriced ? `Known ${token.symbol} value only. Unpriced positions and vault-held stock legs are not added.` : positions.length > 0 ? `Current pool value, not historical cost. Uncollected LP fees are unavailable and excluded.` : `Valued in ${token.symbol} at the pool price.`,
  };
}
