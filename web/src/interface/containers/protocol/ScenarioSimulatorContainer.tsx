'use client';

import { useEffect, useState } from 'react';
import type { ScenarioState } from '../../../domain/scenario';
import { useServices } from '../../ServicesProvider';
import { Skeleton } from '../../ui/atoms/Skeleton/Skeleton';
import { ScenarioSimulator } from '../../ui/organisms/protocol/ScenarioSimulator/ScenarioSimulator';
import { scenarioViewOf } from './scenarioView';

export function ScenarioSimulatorContainer() {
  const services = useServices();
  const scenario = services.status === 'ready' ? services.services.scenario : null;
  const [state, setState] = useState<ScenarioState | null>(null);
  const [vol, setVol] = useState<number | null>(null);

  useEffect(() => {
    if (scenario === null) return undefined;
    return scenario.watch(
      (next) => {
        setState(next);
        setVol((current) => current ?? next.vol);
      },
      () => undefined,
    );
  }, [scenario]);

  if (services.status === 'detecting') return <Skeleton lines={4} label="Loading simulator" />;
  if (scenario === null) return <p>The simulator needs the demo engine. This page is reading the live fork, so the numbers above are real.</p>;
  if (state === null || vol === null) return <Skeleton lines={4} label="Loading simulator" />;
  return (
    <ScenarioSimulator
      {...scenarioViewOf(state)}
      vol={vol}
      onVol={setVol}
      onSnapshot={() => scenario.apply({ kind: 'setVol', vol })}
      onAdvance={() => scenario.apply({ kind: 'advanceDays', days: 5 })}
      onRefresh={() => scenario.apply({ kind: 'refresh' })}
    />
  );
}
