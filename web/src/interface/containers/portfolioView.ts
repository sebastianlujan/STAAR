import type { WalletState } from '../../application/ports/wallet';
import type { Holding, Portfolio } from '../../application/use-cases/listPortfolio';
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

export const isEmptyPortfolio = ({ holdings, positions }: Portfolio): boolean => holdings.length === 0 && positions.length === 0;
