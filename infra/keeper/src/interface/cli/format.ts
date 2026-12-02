import type { FeedCheck } from '../../application/use-cases/check-feeds.ts';
import { aggregatorRoundOf, phaseOf } from '../../domain/round.ts';

const DECIMALS = 8;

export const formatAnswer = (answer: bigint, decimals = DECIMALS): string => {
  const sign = answer < 0n ? '-' : '';
  const digits = (answer < 0n ? -answer : answer).toString().padStart(decimals + 1, '0');
  return `${sign}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
};

export const formatAge = (seconds: bigint): string => `${seconds / 3_600n}h${((seconds % 3_600n) / 60n).toString().padStart(2, '0')}m`;

const row = (check: FeedCheck): string[] =>
  check.ok
    ? [
        check.key,
        check.description,
        `${check.roundId} (p${phaseOf(check.roundId)}/r${aggregatorRoundOf(check.roundId)})`,
        formatAnswer(check.answer),
        formatAge(check.age),
        check.stale ? 'STALE' : 'ok',
      ]
    : [check.key, '', '', '', '', `FAILED: ${check.error}`];

export const formatFeedChecks = (checks: readonly FeedCheck[]): string => {
  const rows = [['feed', 'description', 'latest round', 'answer', 'age', 'status'], ...checks.map(row)];
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((cells) => cells[i]!.length)));
  return rows.map((cells) => cells.map((cell, i) => cell.padEnd(widths[i]!)).join('  ').trimEnd()).join('\n');
};
