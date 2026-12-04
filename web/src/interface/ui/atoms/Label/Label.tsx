import styles from './Label.module.css';

export type LabelKind = 'DEMO DATA' | 'Illustrative' | 'Placeholder' | 'estimate' | 'simulation';

export function Label({ kind }: { kind: LabelKind }) {
  return (
    <span className={styles.label} data-kind={kind}>
      {kind}
    </span>
  );
}
