'use client';

import { watchProtocol } from '../../../application/use-cases/watchProtocol';
import { useServices } from '../../ServicesProvider';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { ContractsList } from '../../ui/organisms/protocol/ContractsList/ContractsList';
import { FeeLadder } from '../../ui/organisms/protocol/FeeLadder/FeeLadder';
import { OracleHealth } from '../../ui/organisms/protocol/OracleHealth/OracleHealth';
import { IntegratorSnippet } from '../../ui/organisms/protocol/IntegratorSnippet/IntegratorSnippet';
import { KeeperPanelContainer } from './KeeperPanelContainer';
import { ScenarioSimulatorContainer } from './ScenarioSimulatorContainer';
import styles from './ProtocolContainer.module.css';
import { riskOfSnippet } from './integratorSnippet';
import { healthPropsOf, rungsOf } from './protocolView';
import { useWatched } from '../shared/useWatched';

export function ProtocolContainer() {
  const services = useServices();
  const contracts = services.status === 'ready' ? services.services.contracts : [];
  const oracle = contracts.find(({ label }) => label === 'Oracle')?.address;
  const protocol = useWatched((ports) => watchProtocol(ports), 'protocol');
  return (
    <div className={styles.page}>
      {protocol.status === 'loading' ? <Skeleton lines={6} label="Reading protocol state" /> : null}
      {protocol.status === 'error' ? <p role="alert">Protocol state could not be read. Retrying.</p> : null}
      {protocol.status === 'ready' && protocol.value.length === 0 ? <p>No baskets are live yet.</p> : null}
      {protocol.status === 'ready'
        ? protocol.value.map((row) => (
            <div key={row.address} className={styles.basket}>
              <OracleHealth {...healthPropsOf(row)} />
              <FeeLadder symbol={row.symbol} rungs={rungsOf(row)} />
              <KeeperPanelContainer row={row} />
              <IntegratorSnippet symbol={row.symbol} code={oracle ? riskOfSnippet(oracle, row.address) : null} />
            </div>
          ))
        : null}
      <ScenarioSimulatorContainer />
      <ContractsList contracts={contracts} />
    </div>
  );
}
