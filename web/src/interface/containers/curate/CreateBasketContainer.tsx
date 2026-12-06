'use client';

import { useEffect, useState } from 'react';
import { createBasket } from '../../../application/use-cases/createBasket';
import { CREATE_STEPS, type ListedAsset } from '../../../domain/create';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { Button } from '../../ui/atoms/Button/Button';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { CapabilityGate } from '../../ui/molecules/CapabilityGate/CapabilityGate';
import { ChartDialog } from '../../ui/organisms/basket/ChartDialog/ChartDialog';
import { CreateBasketForm } from '../../ui/organisms/curate/CreateBasketForm/CreateBasketForm';
import styles from './CreateBasketContainer.module.css';
import { createViewOf, type PickedLeg } from './createView';
import { useGateOf } from '../shared/useGateOf';
import { useTxFlow } from '../shared/useTxFlow';

export type SavedDraft = { id: string; name: string; symbol: string; picked: PickedLeg[]; legSymbols: string[] };

function CreateSheet({ assets, onCancel, initial, onSaved, launch = false }: { assets: readonly ListedAsset[]; onCancel?: () => void; initial?: SavedDraft; onSaved?: (draft: SavedDraft) => void; launch?: boolean }) {
  const services = useServices();
  const gateOf = useGateOf();
  const flow = useTxFlow();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<PickedLeg[]>(initial?.picked ?? []);
  const [name, setName] = useState(initial?.name ?? '');
  const [symbol, setSymbol] = useState(initial?.symbol ?? '');
  if (services.status !== 'ready') return null;
  const { factory } = services.services.ports;
  const gate = gateOf(factory.capability('create'));
  const view = createViewOf({ assets, query, picked, name, symbol, gate: launch ? gate : 'live', simulated: services.services.source.kind === 'demo' });
  const edit = (next: PickedLeg[]) => (flow.reset(), setPicked(next));
  return (
    <CapabilityGate capability={launch ? gate : 'live'}>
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
        cta={{ ...view.cta, label: launch ? view.cta.label : 'Save draft', busy: flow.busy, onClick: launch ? () => flow.run((onState) => createBasket(factory, view.draft, onState)) : () => { onSaved?.({ id: initial?.id ?? crypto.randomUUID(), name: name.trim(), symbol: symbol.trim(), picked, legSymbols: view.legs.map((leg) => leg.symbol) }); onCancel?.(); } }}
        draftOnly={!launch}
        status={flow.status}
        onCancel={onCancel}
      />
    </CapabilityGate>
  );
}

// inline renders the form as Curate's Create view; otherwise a compact entry opens it in a sheet
export function CreateBasketContainer({ inline = false, compact = false, initial, onSaved, launch = false, label }: { inline?: boolean; compact?: boolean; initial?: SavedDraft; onSaved?: (draft: SavedDraft) => void; launch?: boolean; label?: string }) {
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
  const sheet = assets === null ? <Skeleton lines={4} label="Loading listed assets" /> : assets === 'error' ? <p role="alert">Listed assets could not be read.</p> : <CreateSheet key={initial?.id ?? "new"} assets={assets} initial={initial} onSaved={onSaved} launch={launch} onCancel={() => setOpen(false)} />;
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
    <section className={compact ? styles.compact : styles.entry} aria-label="Create a basket">
      {!compact ? <div>
        <h2>Create a basket</h2>
        <p>Pick listed stocks and units. Fork only, the contracts are unaudited.</p>
        {simulated.length > 0 ? <p>Simulated this session: {simulated.map((b) => b.symbol).join(', ')}</p> : null}
      </div> : null}
      <Button onClick={() => setOpen(true)}>
        {label ?? 'New basket draft +'}
      </Button>
      <ChartDialog open={open} title={launch ? "Launch your basket" : "Define your basket"} eyebrow={launch ? "Launch basket" : "Basket draft"} closeLabel="Close basket draft" variant="create" note={launch ? demo ? 'Demo: a create is simulated and nothing is sent.' : 'Fork only. The contracts are unaudited.' : 'Drafts stay in this browser session. Saving does not send a transaction.'} onClose={() => setOpen(false)}>
        {!launch ? <p className={styles.note}>Choose registered assets and fixed units per share. This draft stays in the current session.</p> : null}
        {sheet}
      </ChartDialog>
    </section>
  );
}
