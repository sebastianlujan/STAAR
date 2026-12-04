import type { TxState } from '../../../application/ports/wallet';
import type { TxStatusProps } from '../../ui/molecules/TxStatus/TxStatus';

export function txStatusOf(state: TxState): TxStatusProps | null {
  switch (state.kind) {
    case 'idle':
      return null;
    case 'signing':
      return { icon: 'refresh', text: 'Confirm in your wallet', tone: 'neutral' };
    case 'pending':
      return { icon: 'clock', text: 'Waiting for the block', tone: 'neutral' };
    case 'confirmed':
      return { icon: 'check', text: 'Confirmed', tone: 'good' };
    case 'reverted':
      return { icon: 'warning', text: state.reason, tone: 'bad' };
  }
}
