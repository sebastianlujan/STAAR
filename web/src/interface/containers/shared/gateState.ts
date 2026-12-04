import type { Capability } from '../../../application/ports/capability';
import type { WalletState } from '../../../application/ports/wallet';
import type { DataSource } from '../../composition';
import type { GateState } from '../../ui/atoms/ComingSoon/ComingSoon';

export function gateStateOf(capability: Capability, wallet: WalletState, source: DataSource): GateState {
  if (capability === 'live') return 'live';
  if (capability === 'unavailable') return 'comingSoon';
  if (source.kind === 'demo') return 'demo';
  if (wallet.kind !== 'connected') return 'connect';
  return wallet.onForkChain ? 'comingSoon' : 'switch';
}
