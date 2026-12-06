'use client';

import type { ProtocolRow } from '../../../application/use-cases/watchProtocol';
import { useServices } from '../../ServicesProvider';
import { KeeperPanel } from '../../ui/organisms/protocol/KeeperPanel/KeeperPanel';
import { keeperActionsOf } from './keeperView';
import { useGateOf } from '../shared/useGateOf';
import { useTxFlow } from '../shared/useTxFlow';

export function KeeperPanelContainer({ row }: { row: ProtocolRow }) {
  const services = useServices();
  const flow = useTxFlow();
  const gateOf = useGateOf();
  if (services.status !== 'ready') return null;
  const { risk, seat } = services.services.ports;
  const actions = keeperActionsOf(row, {
    poke: gateOf(risk.capability('refresh')),
    drip: gateOf(seat.capability('payOutRent')),
  }, {
    poke: () => flow.run((onState) => risk.refresh(row.address, onState)),
    drip: () => flow.run((onState) => seat.payOutRent(row.address, onState)),
  });
  return <KeeperPanel symbol={row.symbol} actions={actions} rewards={gateOf(seat.capability('keeperRewards'))} busy={flow.busy} tx={flow.status} />;
}
