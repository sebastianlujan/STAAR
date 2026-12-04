import type { Letter } from '../../../../domain/types';
import { Label } from '../../atoms/Label/Label';
import styles from './PendingUpgradeNote.module.css';

export type PendingUpgradeNoteProps = { letter: Letter; percent: string; remaining: string; estimate?: boolean };

export function PendingUpgradeNote({ letter, percent, remaining, estimate = false }: PendingUpgradeNoteProps) {
  return (
    <p className={styles.note}>
      Grade {letter} pending · fee drops to {percent} in {remaining}
      {estimate ? <Label kind="estimate" /> : null}
    </p>
  );
}
