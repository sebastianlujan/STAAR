import type { Address } from '../../domain/duties.ts';
import type { SeatAuction } from '../ports/protocol.ts';
import type { Logger } from '../ports/runtime.ts';

export type Failure = { readonly duty: string; readonly target: Address; readonly error: string };

const attempt = async (logger: Logger, duty: string, target: Address, run: () => Promise<void>): Promise<Failure[]> => {
  try {
    await run();
    logger.info(duty, { target });
    return [];
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0] ?? '' : String(error);
    logger.warn(`${duty} failed`, { target, error: message });
    return [{ duty, target, error: message }];
  }
};

// One failing target never blocks the others
const each = async <T>(targets: readonly T[], run: (target: T) => Promise<Failure[]>): Promise<Failure[]> => {
  const failures: Failure[] = [];
  for (const target of targets) failures.push(...(await run(target)));
  return failures;
};

export const createSettleAuctions = (deps: { readonly seats: SeatAuction; readonly logger: Logger }) =>
  (baskets: readonly Address[]) =>
    each(baskets, (basket) => attempt(deps.logger, 'settle', basket, () => deps.seats.settle(basket)));

export const createDripRent = (deps: { readonly seats: SeatAuction; readonly logger: Logger }) =>
  (baskets: readonly Address[]) =>
    each(baskets, (basket) => attempt(deps.logger, 'drip', basket, () => deps.seats.drip(basket)));
