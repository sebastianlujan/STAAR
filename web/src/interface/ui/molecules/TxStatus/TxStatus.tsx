import { Icon, type IconName } from '../../atoms/Icon/Icon';
import styles from './TxStatus.module.css';

export type TxStatusProps = { icon: IconName; text: string; tone: 'neutral' | 'good' | 'bad' };

export function TxStatus({ icon, text, tone }: TxStatusProps) {
  return (
    <p className={styles.status} data-tone={tone} role="status">
      <Icon name={icon} size={16} />
      {text}
    </p>
  );
}
