import type { SeatAccount } from '../../../application/ports/seat';
import type { CurateRow } from '../../../application/use-cases/listCurate';
import { formatAmount } from '../../../domain/amount';
import { basketInfoOf } from '../../../domain/basketInfo';
import { feeText } from '../../../domain/fee';
import { AUCTION_SECONDS, EXTENSION_SECONDS, TERM_SECONDS } from '../../../domain/seat';
import type { Address, Seconds } from '../../../domain/types';
import { formatClock } from '../../format';
import type { SeatCardProps } from '../../ui/organisms/curate/SeatCard/SeatCard';
import { shorten } from '../shared/walletView';

const RULE = `Bids run ${AUCTION_SECONDS / 60} minutes. A bid in the last ${EXTENSION_SECONDS / 60} minutes extends the auction to ${EXTENSION_SECONDS / 60} minutes after it. Each bid must beat the high bid by 5%.`;
const PHASE_TEXT = { idle: 'No bids yet', open: 'Auction open', ended: 'Auction ended, waiting for settlement', term: 'Term running, next auction after it ends' } as const;

const FLOOR_NOTE = { grade: 'Floor set by the grade', lvr: 'Floor set by price risk', pending: 'Price-risk floor pending on this fork' } as const;

export type SeatCardView = Omit<SeatCardProps, 'claims' | 'refund' | 'settle' | 'busy' | 'status'>;

export function seatCardOf(row: CurateRow, now: Seconds): SeatCardView {
  const { epoch } = row;
  const usdg = row.currencies[1];
  const money = (amount: bigint) => `${formatAmount(amount, usdg.decimals, 2)} ${usdg.symbol}`;
  const high = epoch.kind === 'open' || epoch.kind === 'ended' ? epoch.high : 0n;
  return {
    symbol: row.symbol,
    name: basketInfoOf(row.symbol)?.name ?? null,
    phase: epoch.kind,
    holder: epoch.kind === 'term' ? shorten(epoch.manager) : null,
    term: epoch.kind === 'term' ? { remaining: formatClock(epoch.end - now), length: `${TERM_SECONDS / 3_600} hours` } : null,
    feeRights: `While seated the LP fee is 0 and the seat holder earns the whole grade fee (${feeText(row.gradeFeePips)}). LPs earn the rent instead.`,
    auction: {
      status: PHASE_TEXT[epoch.kind],
      timeLeft: epoch.kind === 'open' ? formatClock(epoch.end - now) : null,
      highBid: high === 0n ? 'None' : money(high),
      rule: RULE,
    },
    floor: `${money(row.floor.amount)} per day`,
    floorNote: FLOOR_NOTE[row.floor.source],
  };
}

export const seatOptionsOf = (rows: readonly { address: Address; symbol: string }[]) =>
  rows.map((row) => {
    const name = basketInfoOf(row.symbol)?.name;
    return { value: row.address, label: name ? `${row.symbol} · ${name}` : row.symbol };
  });

// picked may come from a URL, so match the address case-insensitively
export const pickedRow = <R extends { address: Address }>(rows: readonly R[], picked: string | null): R | undefined => rows.find((row) => row.address.toLowerCase() === picked?.toLowerCase()) ?? rows[0];

export function accountOf(row: CurateRow, account: SeatAccount) {
  const [first, second] = row.currencies;
  const labelled = ([[first, account.claims[0]], [second, account.claims[1]]] as const)
    .filter(([, amount]) => amount > 0n)
    .map(([token, amount]) => ({ token, amount, label: `Claim ${formatAmount(amount, token.decimals, 4)} ${token.symbol}` }));
  const refund = account.refund > 0n ? { amount: account.refund, label: `Withdraw ${formatAmount(account.refund, second.decimals, 2)} ${second.symbol}` } : null;
  return { claims: labelled, refund };
}
