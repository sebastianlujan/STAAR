import type { CurateRow } from '../../../application/use-cases/listCurate';
import { formatAmount, parseAmount } from '../../../domain/amount';
import { feeText } from '../../../domain/fee';
import { bidCheck, breakEvenVolume, curatorPnl, minNextBid } from '../../../domain/seat';
import type { GateState } from '../../ui/atoms/ComingSoon/ComingSoon';
import type { BreakEvenProps } from '../../ui/molecules/BreakEven/BreakEven';

const REASONS = {
  'term-active': 'A term is running. Bidding opens when it ends.',
  frozen: 'Bids pause while the grade is frozen.',
  'auction-ended': 'The auction has ended. Settle it first.',
} as const;

const GATE_REASONS = {
  connect: 'Connect a wallet on the fork to bid',
  switch: 'Switch to the fork to bid',
  comingSoon: 'Bidding is coming soon',
  demo: 'Bidding needs a wallet on the fork',
} as const;

export type BidView = { amount: bigint | null; minimum: string; cta: { label: string; reason: string | null; disabled: boolean }; preview: string | null; rent: bigint };

export function initialBidAmount(row: CurateRow): string {
  const minimum = minNextBid(row.floor.amount, row.epoch.kind === 'open' ? row.epoch.high : 0n);
  const decimals = row.currencies[1].decimals;
  return formatAmount(minimum, decimals, decimals).replaceAll(',', '');
}

export function bidViewOf(row: CurateRow, text: string, gate: GateState, balance: bigint | null = null): BidView {
  const usdg = row.currencies[1];
  const money = (value: bigint) => `${formatAmount(value, usdg.decimals, 2)} ${usdg.symbol}`;
  const high = row.epoch.kind === 'open' ? row.epoch.high : 0n;
  const min = minNextBid(row.floor.amount, high);
  const amount = parseAmount(text, usdg.decimals);
  const check = amount === null || amount === 0n ? null : bidCheck(row.epoch, row.floor.amount, row.frozen, amount);
  const blocked = (reason: string) => ({ label: 'Place bid', reason, disabled: true });
  const cta =
    check !== null && !check.ok && check.reason !== 'below-minimum' ? blocked(REASONS[check.reason])
    : gate !== 'live' ? blocked(GATE_REASONS[gate])
    : check === null ? blocked('Enter an amount')
    : !check.ok ? blocked(`Bid at least ${money(min)}`)
    : balance !== null && amount !== null && amount > balance ? blocked(`Not enough ${usdg.symbol}`)
    : { label: 'Place bid', reason: null, disabled: false };
  return {
    amount,
    minimum: money(min),
    cta,
    preview: amount !== null && amount >= min ? `Rent of ${money(amount)} per day streams to LPs for a 24 hour term. If you are outbid it is refunded.` : null,
    rent: amount !== null && amount >= min ? amount : min,
  };
}

export function breakEvenOf(row: CurateRow, rent: bigint, percent: number): Omit<BreakEvenProps, 'onVolume'> {
  const usdg = row.currencies[1];
  const money = (value: bigint) => `${formatAmount(value, usdg.decimals, 0)} ${usdg.symbol}`;
  const even = breakEvenVolume(rent, row.gradeFeePips);
  const volume = (even * BigInt(percent)) / 100n;
  const raw = curatorPnl(rent, volume, row.gradeFeePips);
  const pnl = raw > -(10n ** BigInt(usdg.decimals - 2)) && raw < 0n ? 0n : raw;
  return {
    rent: `${formatAmount(rent, usdg.decimals, 2)} ${usdg.symbol} per day`,
    rate: feeText(row.gradeFeePips),
    breakEven: `${money(even)} per day`,
    percent,
    volume: `${money(volume)} per day`,
    pnl: { text: `${pnl < 0n ? '-' : '+'}${money(pnl < 0n ? -pnl : pnl)} per day`, tone: pnl < 0n ? 'down' : 'up' },
  };
}
