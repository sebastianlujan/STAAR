import type { WalletState } from '../../application/ports/wallet';
import type { Collectable, Holding, Portfolio } from '../../application/use-cases/listPortfolio';
import { formatAmount } from '../../domain/amount';
import type { Address } from '../../domain/types';
import type { DataSource } from '../composition';
import type { HoldingRow } from '../ui/organisms/Portfolio';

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

export const isEmptyPortfolio = (portfolio: Portfolio): boolean => portfolio.holdings.length === 0 && portfolio.positions.length === 0 && collectRowsOf(portfolio).length === 0;

// compact suffixes (K, M) would still leak the magnitude, so they are masked with the digits
export const maskFigures = (text: string): string => text.replace(/\d[\d,.]*[KMBT]?/g, '•••');
