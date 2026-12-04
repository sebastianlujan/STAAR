import type { GateState } from '../../ui/atoms/ComingSoon/ComingSoon';
import type { ProtocolRow } from '../../../application/use-cases/watchProtocol';
import type { KeeperAction } from '../../ui/organisms/protocol/KeeperPanel/KeeperPanel';

const GATE_LABELS = {
  connect: 'Connect a wallet on the fork',
  switch: 'Switch to the fork',
  comingSoon: 'Coming soon',
  demo: 'Connect a wallet on the fork',
} as const;

type Caps = Record<'poke' | 'drip', GateState>;
type Calls = Record<'poke' | 'drip', () => void>;

export function keeperActionsOf({ health }: ProtocolRow, caps: Caps, calls: Calls): KeeperAction[] {
  const button = (call: () => void, label: string, cap: GateState) => ({ label: cap === 'live' ? label : GATE_LABELS[cap], onClick: call, disabled: cap !== 'live' });
  return [
    {
      name: 'sample',
      title: 'Record prices',
      status: `Last sampled ${health.lastSampled}, ${health.marketSamples} market samples`,
      button: null,
      hint: 'Run by the keeper each weekday after 21:05 UTC with verified round hints; one-click sampling is coming soon.',
    },
    {
      name: 'poke',
      title: 'Refresh grade',
      status: health.storedFrozen === health.liveFrozen ? 'The stored pause flag matches the live state' : 'A refresh would change the pause flag',
      button: button(calls.poke, 'Refresh grade', caps.poke),
    },
    {
      name: 'drip',
      title: 'Pay out rent',
      status: 'Rent streams to in-range LPs with every swap and liquidity change; this pays out what has not streamed yet',
      button: button(calls.drip, 'Pay out rent', caps.drip),
    },
  ];
}
