import styles from './ComingSoon.module.css';

export type GateState = 'live' | 'connect' | 'switch' | 'comingSoon' | 'demo';
export type ComingSoonProps = { capability: GateState; note?: string; href?: string };

const TEXT: Record<Exclude<GateState, 'live'>, string> = {
  connect: 'Connect a wallet',
  switch: 'Switch to the fork',
  comingSoon: 'Coming soon',
  demo: 'Demo data · connect to the fork to do this for real',
};

export function ComingSoon({ capability, note, href }: ComingSoonProps) {
  if (capability === 'live') return null;
  return (
    <span className={styles.chip} data-capability={capability}>
      <span className={styles.text}>{TEXT[capability]}</span>
      {capability === 'comingSoon' && note ? (
        <span className={styles.note}>
          {href ? <a href={href}>{note}</a> : note}
        </span>
      ) : null}
    </span>
  );
}
