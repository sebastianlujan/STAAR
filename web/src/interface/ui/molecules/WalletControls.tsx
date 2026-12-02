import { Button } from '../atoms/Button';
import styles from './WalletControls.module.css';

export type WalletControlsProps = {
  action: { label: string; busy: boolean; onClick: () => void } | null;
  faucet: { busy: boolean; onClick: () => void } | null;
  note: string | null;
};

export function WalletControls({ action, faucet, note }: WalletControlsProps) {
  return (
    <div className={styles.controls}>
      {note === null ? null : <span className={styles.note} role="status">{note}</span>}
      {faucet === null ? null : <Button variant="ghost" loading={faucet.busy} onClick={faucet.onClick}>Get test funds</Button>}
      {action === null ? null : <Button loading={action.busy} onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}
