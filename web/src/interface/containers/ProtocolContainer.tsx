'use client';

import { watchProtocol } from '../../application/use-cases/watchProtocol';
import { useServices } from '../ServicesProvider';
import { Skeleton } from '../ui/atoms/Skeleton';
import { ContractsList } from '../ui/organisms/ContractsList';
import { OracleHealth } from '../ui/organisms/OracleHealth';
import styles from './ProtocolContainer.module.css';
import { healthPropsOf } from './protocolView';
import { useWatched } from './useWatched';

export function ProtocolContainer() {
  const services = useServices();
  const protocol = useWatched((ports) => watchProtocol(ports), 'protocol');
  return (
    <div className={styles.page}>
      {protocol.status === 'loading' ? <Skeleton lines={6} label="Reading protocol state" /> : null}
      {protocol.status === 'error' ? <p role="alert">Protocol state could not be read. Retrying.</p> : null}
      {protocol.status === 'ready' && protocol.value.length === 0 ? <p>No baskets are live yet.</p> : null}
      {protocol.status === 'ready' ? protocol.value.map((row) => <OracleHealth key={row.address} {...healthPropsOf(row)} />) : null}
      <ContractsList contracts={services.status === 'ready' ? services.services.contracts : []} />
    </div>
  );
}
