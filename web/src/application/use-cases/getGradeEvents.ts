import type { Address } from '../../domain/types';
import type { HistoryRange } from '../ports/marketData';
import type { GradeEvent } from '../ports/risk';
import type { Ports } from '../ports/ports';

export type GradeEvents = { status: 'unavailable' } | { status: 'ready'; events: readonly GradeEvent[] };

export async function getGradeEvents({ risk }: Pick<Ports, 'risk'>, basket: Address, range: HistoryRange): Promise<GradeEvents> {
  if (risk.capability('gradeHistory') === 'unavailable') return { status: 'unavailable' };
  return { status: 'ready', events: await risk.gradeHistory(basket, range) };
}
