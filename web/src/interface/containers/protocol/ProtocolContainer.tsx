'use client';

import { useState } from 'react';
import { watchProtocol } from '../../../application/use-cases/watchProtocol';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { ContractsList } from '../../ui/organisms/protocol/ContractsList/ContractsList';
import { FeeLadder } from '../../ui/organisms/protocol/FeeLadder/FeeLadder';
import { OracleHealth } from '../../ui/organisms/protocol/OracleHealth/OracleHealth';
import { IntegratorSnippet } from '../../ui/organisms/protocol/IntegratorSnippet/IntegratorSnippet';
import { KeeperPanelContainer } from './KeeperPanelContainer';
import { ScenarioSimulatorContainer } from './ScenarioSimulatorContainer';
import { pickedRow, seatOptionsOf } from '../curate/curateView';
import picker from '../shared/EarnContainer.module.css';
import styles from './ProtocolContainer.module.css';
import { riskOfSnippet } from './integratorSnippet';
import { healthPropsOf, rungsOf } from './protocolView';
import { useWatched } from '../shared/useWatched';

export function ProtocolContainer() {
  const services = useServices();
  const contracts = services.status === 'ready' ? services.services.contracts : [];
  const oracle = contracts.find(({ label }) => label === 'Oracle')?.address;
  const protocol = useWatched((ports) => watchProtocol(ports), 'protocol');
  const [picked, setPicked] = useState<Address | null>(null);
  const rows = protocol.status === 'ready' ? protocol.value : [];
  const row = pickedRow(rows, picked);
  return (
    <div className={styles.page}>
      {protocol.status === 'loading' ? <Skeleton lines={6} label="Reading protocol state" /> : null}
      {protocol.status === 'error' ? <p role="alert">Protocol state could not be read. Retrying.</p> : null}
      {protocol.status === 'ready' && protocol.value.length === 0 ? <p>No baskets are live yet.</p> : null}
      {row ? (
        <div className={styles.basket}>
          {rows.length > 1 ? (
            <label className={picker.picker}>
              <span>Basket</span>
              <select value={row.address} onChange={(e) => setPicked(e.target.value as Address)}>
                {seatOptionsOf(rows).map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <OracleHealth {...healthPropsOf(row)} />
          <FeeLadder symbol={row.symbol} rungs={rungsOf(row)} />
          <KeeperPanelContainer key={row.address} row={row} />
          <IntegratorSnippet symbol={row.symbol} code={oracle ? riskOfSnippet(oracle, row.address) : null} />
        </div>
      ) : null}
      <ScenarioSimulatorContainer />
      <ContractsList contracts={contracts} />
    </div>
  );
}
