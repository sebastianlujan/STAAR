import { TickerOrb } from '../atoms/TickerOrb';
import styles from './NetworkChip.module.css';

export type NetworkState = 'checking' | 'live' | 'offline' | 'demo';

export type NetworkChipProps = {
  name: string;
  // a ticker whose logo stands for the network, e.g. HOOD for Robinhood Chain
  logo?: string;
  state: NetworkState;
  detail: string;
};

const STATE_TEXT: Record<NetworkState, string> = {
  checking: 'checking',
  live: 'live',
  offline: 'offline',
  demo: 'simulated data',
};

// the network as a logo and a name, with its health as a dot; the words live in the tooltip and the accessible name
export function NetworkChip({ name, logo, state, detail }: NetworkChipProps) {
  return (
    <span className={styles.chip} role="status" aria-label={`Network: ${name}, ${STATE_TEXT[state]}`} title={detail} data-state={state}>
      {logo ? <TickerOrb symbol={logo} size={18} /> : null}
      <span className={styles.name}>{name}</span>
      <i className={styles.dot} aria-hidden="true" />
    </span>
  );
}
