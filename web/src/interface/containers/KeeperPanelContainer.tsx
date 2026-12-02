'use client';

import type { ProtocolRow } from '../../application/use-cases/watchProtocol';
import { useServices } from '../ServicesProvider';
import { KeeperPanel } from '../ui/organisms/KeeperPanel';
import { keeperActionsOf } from './keeperView';
import { useTxFlow } from './useTxFlow';

export function KeeperPanelContainer({ row }: { row: ProtocolRow }) {
  const services = useServices();
  const flow = useTxFlow();
  if (services.status !== 'ready') return null;
  const { risk, seat } = services.services.ports;
  const actions = keeperActionsOf(row, {
    poke: risk.capability('refresh'),
    drip: seat.capability('payOutRent'),
  }, {
    poke: () => flow.run((onState) => risk.refresh(row.address, onState)),
    drip: () => flow.run((onState) => seat.payOutRent(row.address, onState)),
  });
  return <KeeperPanel actions={actions} rewards={seat.capability('keeperRewards')} busy={flow.busy} tx={flow.status} />;
}
