import styles from './ComingSoon.module.css';

export type CapabilityValue = 'unavailable' | 'preview' | 'live';
export type ComingSoonProps = { capability: CapabilityValue; note?: string; href?: string };

export function ComingSoon({ capability, note, href }: ComingSoonProps) {
  if (capability === 'live') return null;
  return (
    <span className={styles.chip} data-capability={capability}>
      <span className={styles.text}>Coming soon</span>
      {capability === 'unavailable' && note ? (
        <span className={styles.note}>
          {href ? <a href={href}>{note}</a> : note}
        </span>
      ) : null}
    </span>
  );
}
