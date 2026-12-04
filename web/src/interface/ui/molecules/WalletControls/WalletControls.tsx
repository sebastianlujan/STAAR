import { Button } from '../../atoms/Button/Button';
import { Icon, type IconName } from '../../atoms/Icon/Icon';
import styles from './WalletControls.module.css';

export type WalletControlsProps = {
  action: { label: string; busy: boolean; onClick: () => void } | null;
  faucet: { busy: boolean; onClick: () => void } | null;
  note: { text: string; icon: IconName } | null;
};

export function WalletControls({ action, faucet, note }: WalletControlsProps) {
  return (
    <div className={styles.controls}>
      {note === null ? null : (
        <span className={styles.note} role="status">
          <Icon name={note.icon} size={14} />
          {note.text}
        </span>
      )}
      {faucet === null ? null : <Button variant="ghost" loading={faucet.busy} onClick={faucet.onClick}>Get test funds</Button>}
      {action === null ? null : <Button loading={action.busy} onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}
