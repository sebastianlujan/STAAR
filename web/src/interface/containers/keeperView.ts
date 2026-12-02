import type { CapabilityValue } from '../ui/atoms/ComingSoon';
import type { ProtocolRow } from '../../application/use-cases/watchProtocol';
import type { KeeperAction } from '../ui/organisms/KeeperPanel';

type Caps = Record<'poke' | 'drip', CapabilityValue>;
type Calls = Record<'poke' | 'drip', () => void>;

export function keeperActionsOf({ health }: ProtocolRow, caps: Caps, calls: Calls): KeeperAction[] {
  const button = (call: () => void, label: string, cap: CapabilityValue) => ({ label, onClick: call, disabled: cap !== 'live' });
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
      button: button(calls.poke, caps.poke === 'live' ? 'Refresh grade' : 'Connect a wallet on the fork', caps.poke),
    },
    {
      name: 'drip',
      title: 'Pay out rent',
      status: 'Rent streams to in-range LPs with every swap and liquidity change; this pays out what has not streamed yet',
      button: button(calls.drip, caps.drip === 'live' ? 'Pay out rent' : 'Connect a wallet on the fork', caps.drip),
    },
  ];
}
