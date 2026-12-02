'use client';

import { watchProtocol } from '../../application/use-cases/watchProtocol';
import { useServices } from '../ServicesProvider';
import { Skeleton } from '../ui/atoms/Skeleton';
import { ContractsList } from '../ui/organisms/ContractsList';
import { FeeLadder } from '../ui/organisms/FeeLadder';
import { OracleHealth } from '../ui/organisms/OracleHealth';
import { KeeperPanelContainer } from './KeeperPanelContainer';
import { ScenarioSimulatorContainer } from './ScenarioSimulatorContainer';
import styles from './ProtocolContainer.module.css';
import { healthPropsOf, rungsOf } from './protocolView';
import { useWatched } from './useWatched';

export function ProtocolContainer() {
  const services = useServices();
  const protocol = useWatched((ports) => watchProtocol(ports), 'protocol');
  return (
    <div className={styles.page}>
      {protocol.status === 'loading' ? <Skeleton lines={6} label="Reading protocol state" /> : null}
      {protocol.status === 'error' ? <p role="alert">Protocol state could not be read. Retrying.</p> : null}
      {protocol.status === 'ready' && protocol.value.length === 0 ? <p>No baskets are live yet.</p> : null}
      {protocol.status === 'ready' ? protocol.value.map((row) => (
            <div key={row.address} className={styles.basket}>
              <OracleHealth {...healthPropsOf(row)} />
              <FeeLadder symbol={row.symbol} rungs={rungsOf(row)} />
              <KeeperPanelContainer row={row} />
            </div>
          )) : null}
      <ScenarioSimulatorContainer />
      <ContractsList contracts={services.status === 'ready' ? services.services.contracts : []} />
    </div>
  );
}
