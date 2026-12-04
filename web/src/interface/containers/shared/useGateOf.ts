'use client';

import type { Capability } from '../../../application/ports/capability';
import { useServices } from '../../ServicesProvider';
import type { GateState } from '../../ui/atoms/ComingSoon/ComingSoon';
import { gateStateOf } from './gateState';
import { useWalletState } from './useWalletState';

export function useGateOf(): (capability: Capability) => GateState {
  const services = useServices();
  const wallet = useWalletState();
  return (capability) => (services.status === 'ready' ? gateStateOf(capability, wallet, services.services.source) : 'comingSoon');
}
