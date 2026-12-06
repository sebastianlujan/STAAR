import type { ContractEntry } from '../../../../composition';
import { CopyButton } from '../../../molecules/CopyButton/CopyButton';
import { Disclosure } from '../../../molecules/Disclosure/Disclosure';
import styles from './ContractsList.module.css';

export function ContractsList({ contracts }: { contracts: readonly ContractEntry[] }) {
  return (
    <section className={styles.section} aria-label="Contracts">
      <Disclosure title="Contracts">
        {contracts.length === 0 ? (
          <p className={styles.note}>Demo data: no contracts are deployed. Connect to the fork to see the live addresses.</p>
        ) : (
          <ul className={styles.list}>
            {contracts.map(({ label, address }) => (
              <li key={label} className={styles.row}>
                <span className={styles.name}>{label}</span>
                <code className={styles.address}>{address}</code>
                <CopyButton text={address} label={`${label} address`} />
              </li>
            ))}
          </ul>
        )}
      </Disclosure>
    </section>
  );
}
