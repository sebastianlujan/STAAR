'use client';

import { useEffect, useState } from 'react';
import { createBasket } from '../../../application/use-cases/createBasket';
import type { ListedAsset } from '../../../domain/create';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { Button } from '../../ui/atoms/Button';
import { Skeleton } from '../../ui/atoms/Skeleton';
import { CreateBasketForm } from '../../ui/organisms/curate/CreateBasketForm/CreateBasketForm';
import { TradeTicketDialog } from '../../ui/organisms/shared/TradeTicketDialog/TradeTicketDialog';
import { createViewOf, type PickedLeg } from './createView';
import { useGateOf } from '../shared/useGateOf';
import { useTxFlow } from '../shared/useTxFlow';

function CreateSheet({ assets, onClose }: { assets: readonly ListedAsset[]; onClose: () => void }) {
  const services = useServices();
  const gateOf = useGateOf();
  const flow = useTxFlow();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<PickedLeg[]>([]);
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  if (services.status !== 'ready') return null;
  const { factory } = services.services.ports;
  const gate = gateOf(factory.capability('create'));
  const simulated = services.services.source.kind === 'demo';
  const view = createViewOf({ assets, query, picked, name, symbol, gate, simulated });
  const edit = (next: PickedLeg[]) => (flow.reset(), setPicked(next));
  return (
    <CreateBasketForm
      simulated={simulated}
      onClose={onClose}
      query={query}
      onQuery={setQuery}
      total={assets.length}
      options={view.options}
      onAdd={(token) => edit([...picked, { token: token as Address, units: '1' }])}
      legs={view.legs}
      onUnits={(token, units) => edit(picked.map((leg) => (leg.token === token ? { ...leg, units } : leg)))}
      onRemove={(token) => edit(picked.filter((leg) => leg.token !== token))}
      name={name}
      onName={(value) => (flow.reset(), setName(value))}
      symbol={symbol}
      onSymbol={(value) => (flow.reset(), setSymbol(value))}
      nav={view.nav}
      valid={view.valid}
      cta={{ ...view.cta, busy: flow.busy, onClick: () => flow.run((onState) => createBasket(factory, view.draft, onState)) }}
      status={flow.status}
    />
  );
}

// Curate's "New basket" action: opens the define and review dialog over the create view
export function CreateBasketContainer() {
  const services = useServices();
  const [open, setOpen] = useState(false);
  const [assets, setAssets] = useState<readonly ListedAsset[] | 'error' | null>(null);
  const factory = services.status === 'ready' ? services.services.ports.factory : null;
  useEffect(() => {
    if (!open || factory === null) return;
    factory.listAssets().then(setAssets, () => setAssets('error'));
  }, [open, factory]);
  if (services.status !== 'ready' || factory === null) return null;
  const demo = services.services.source.kind === 'demo';
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        {demo ? 'New basket draft +' : 'New basket +'}
      </Button>
      <TradeTicketDialog open={open} label="Define your basket" onClose={close} wide>
        {assets === null ? <Skeleton lines={4} label="Loading listed assets" /> : assets === 'error' ? <p role="alert">Listed assets could not be read.</p> : <CreateSheet assets={assets} onClose={close} />}
      </TradeTicketDialog>
    </>
  );
}
