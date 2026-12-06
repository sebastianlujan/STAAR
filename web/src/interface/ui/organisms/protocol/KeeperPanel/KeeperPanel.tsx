import { Button } from '../../../atoms/Button/Button';
import { ComingSoon, type GateState } from '../../../atoms/ComingSoon/ComingSoon';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus/TxStatus';
import styles from './KeeperPanel.module.css';

export type KeeperAction = { name: 'sample' | 'poke' | 'drip'; title: string; status: string; button: { label: string; onClick: () => void; disabled: boolean } | null; hint?: string };
export type KeeperPanelProps = { symbol: string; actions: readonly KeeperAction[]; rewards: GateState; busy: boolean; tx: TxStatusProps | null };

export function KeeperPanel({ symbol, actions, rewards, busy, tx }: KeeperPanelProps) {
  return (
    <section className={styles.section} aria-label={`${symbol} keeper functions`}>
      <h2>{symbol} keeper functions</h2>
      <p className={styles.note}>Anyone can call these. They keep the grade fresh and the rent flowing.</p>
      <ul className={styles.list}>
        {actions.map(({ name, title, status, button, hint }) => (
          <li key={name} className={styles.row}>
            <div className={styles.what}>
              <b>{title}</b> <code>{name}</code>
              <span className={styles.status}>{status}</span>
            </div>
            {button ? (
              <Button variant="ghost" onClick={button.onClick} disabled={button.disabled || busy}>
                {button.label}
              </Button>
            ) : (
              <span className={styles.status}>{hint}</span>
            )}
          </li>
        ))}
        <li className={styles.row}>
          <div className={styles.what}>
            <b>Keeper rewards</b>
            <span className={styles.status}>Paying callers for these functions</span>
          </div>
          <ComingSoon capability={rewards} />
        </li>
      </ul>
      {tx ? <TxStatus {...tx} /> : null}
    </section>
  );
}
