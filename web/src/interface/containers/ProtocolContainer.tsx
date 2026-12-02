'use client';

import { useServices } from '../ServicesProvider';
import { ContractsList } from '../ui/organisms/ContractsList';
import styles from './ProtocolContainer.module.css';

export function ProtocolContainer() {
  const services = useServices();
  return (
    <div className={styles.page}>
      <ContractsList contracts={services.status === 'ready' ? services.services.contracts : []} />
    </div>
  );
}
