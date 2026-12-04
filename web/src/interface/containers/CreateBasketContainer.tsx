'use client';

import { useEffect, useState } from 'react';
import { createBasket } from '../../application/use-cases/createBasket';
import { CREATE_STEPS, type ListedAsset } from '../../domain/create';
import type { Address } from '../../domain/types';
import { useServices } from '../ServicesProvider';
import { Button } from '../ui/atoms/Button';
import { Skeleton } from '../ui/atoms/Skeleton';
import { CapabilityGate } from '../ui/molecules/CapabilityGate';
import { ChartDialog } from '../ui/organisms/ChartDialog';
import { CreateBasketForm } from '../ui/organisms/CreateBasketForm';
import styles from './CreateBasketContainer.module.css';
import { createViewOf, type PickedLeg } from './createView';
import { useGateOf } from './useGateOf';
import { useTxFlow } from './useTxFlow';

function CreateSheet({ assets }: { assets: readonly ListedAsset[] }) {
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
  const view = createViewOf({ assets, query, picked, name, symbol, gate, simulated: services.services.source.kind === 'demo' });
  const edit = (next: PickedLeg[]) => (flow.reset(), setPicked(next));
  return (
    <CapabilityGate capability={gate}>
      <CreateBasketForm
        query={query}
        onQuery={setQuery}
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
        steps={CREATE_STEPS}
        cta={{ ...view.cta, busy: flow.busy, onClick: () => flow.run((onState) => createBasket(factory, view.draft, onState)) }}
        status={flow.status}
      />
    </CapabilityGate>
  );
}

// inline renders the form as Curate's Create view; otherwise a compact entry opens it in a sheet
export function CreateBasketContainer({ inline = false }: { inline?: boolean }) {
  const services = useServices();
  const [opened, setOpen] = useState(false);
  const open = inline || opened;
  const [assets, setAssets] = useState<readonly ListedAsset[] | 'error' | null>(null);
  const factory = services.status === 'ready' ? services.services.ports.factory : null;
  useEffect(() => {
    if (!open || factory === null) return;
    factory.listAssets().then(setAssets, () => setAssets('error'));
  }, [open, factory]);
  if (services.status !== 'ready' || factory === null) return null;
  const demo = services.services.source.kind === 'demo';
  const simulated = factory.simulated();
  const sheet = assets === null ? <Skeleton lines={4} label="Loading listed assets" /> : assets === 'error' ? <p role="alert">Listed assets could not be read.</p> : <CreateSheet assets={assets} />;
  if (inline) {
    return (
      <section className={styles.inline} aria-label="Create a basket">
        <p className={styles.note}>{demo ? 'Demo: a create is simulated and nothing is sent.' : 'Fork only. The contracts are unaudited.'}</p>
        {simulated.length > 0 ? <p className={styles.note}>Simulated this session: {simulated.map((b) => b.symbol).join(', ')}</p> : null}
        {sheet}
      </section>
    );
  }
  return (
    <section className={styles.entry} aria-label="Create a basket">
      <div>
        <h2>Create a basket</h2>
        <p>Pick listed stocks and units. Fork only, the contracts are unaudited.</p>
        {simulated.length > 0 ? <p>Simulated this session: {simulated.map((b) => b.symbol).join(', ')}</p> : null}
      </div>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Create a basket
      </Button>
      <ChartDialog open={open} title="Create a basket" closeLabel="Close" narrow note={demo ? 'Demo: a create is simulated and nothing is sent.' : 'Fork only. The contracts are unaudited.'} onClose={() => setOpen(false)}>
        {sheet}
      </ChartDialog>
    </section>
  );
}
