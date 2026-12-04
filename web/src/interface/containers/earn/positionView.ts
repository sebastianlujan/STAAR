import type { Position } from '../../../application/ports/pool';
import { isInRange } from '../../../domain/liquidity';
import type { PositionItemProps } from '../../ui/molecules/PositionItem/PositionItem';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

export const positionItemOf = ({ tokenId, liquidity, tickLower, tickUpper }: Position, tick: number): Omit<PositionItemProps, 'onRemove' | 'disabled'> => ({
  id: tokenId.toString(),
  liquidity: compact.format(Number(liquidity)),
  range: `Ticks ${tickLower} to ${tickUpper}`,
  inRange: isInRange(tick, tickLower, tickUpper),
});
