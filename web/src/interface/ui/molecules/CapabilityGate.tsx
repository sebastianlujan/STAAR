import type { ReactNode } from 'react';
import { ComingSoon, type CapabilityValue } from '../atoms/ComingSoon';
import styles from './CapabilityGate.module.css';

export type CapabilityGateProps = { capability: CapabilityValue; note?: string; href?: string; children: ReactNode };

export function CapabilityGate({ capability, note, href, children }: CapabilityGateProps) {
  return (
    <div className={styles.gate} data-capability={capability}>
      {capability === 'unavailable' ? null : (
        <div className={styles.body} inert={capability === 'preview'}>
          {children}
        </div>
      )}
      <ComingSoon capability={capability} note={note} href={href} />
    </div>
  );
}
