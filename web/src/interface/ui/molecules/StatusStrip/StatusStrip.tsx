import { Icon, type IconName } from '../../atoms/Icon/Icon';
import styles from './StatusStrip.module.css';

export type StatusStripProps = { swapsOpen: boolean; gradeFresh: boolean };

type Tone = 'ok' | 'wait' | 'paused';
const ICON: Record<Tone, IconName> = { ok: 'check', wait: 'clock', paused: 'snow' };

// exits never pause: mint / redeem in kind, LP add / remove, settle and drip stay open while frozen
export function StatusStrip({ swapsOpen, gradeFresh }: StatusStripProps) {
  const items: [Tone, string][] = [
    [swapsOpen ? 'ok' : 'paused', swapsOpen ? 'Swaps open' : 'Swaps paused'],
    ['ok', 'Exits open'],
    [gradeFresh ? 'ok' : 'wait', gradeFresh ? 'Grade fresh' : 'Grade stale'],
  ];
  return (
    <ul className={styles.strip} aria-label="Basket status">
      {items.map(([tone, text]) => (
        <li key={text} data-tone={tone}>
          <Icon name={ICON[tone]} size={14} />
          {text}
        </li>
      ))}
    </ul>
  );
}
