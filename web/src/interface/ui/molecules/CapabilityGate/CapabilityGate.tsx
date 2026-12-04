import type { ReactNode } from 'react';
import { ComingSoon, type GateState } from '../../atoms/ComingSoon/ComingSoon';
import styles from './CapabilityGate.module.css';

export type CapabilityGateProps = { capability: GateState; note?: string; href?: string; children: ReactNode };

export function CapabilityGate({ capability, note, href, children }: CapabilityGateProps) {
  return (
    <div className={styles.gate} data-capability={capability}>
      {capability === 'comingSoon' ? null : (
        <div className={styles.body} inert={capability !== 'live'}>
          {children}
        </div>
      )}
      <ComingSoon capability={capability} note={note} href={href} />
    </div>
  );
}
