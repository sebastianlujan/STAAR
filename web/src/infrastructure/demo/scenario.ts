import type { ScenarioPort } from '../../application/ports/scenario';
import type { DemoEngine } from './engine';
import type { DemoSeat } from './seat';

export const createDemoScenario = (engine: DemoEngine, seat: DemoSeat): ScenarioPort => ({
  apply(event) {
    seat.handle(event);
    engine.apply(event);
  },
  watch: (onValue) => {
    onValue(engine.snapshot().scenario);
    return engine.subscribe((snapshot) => onValue(snapshot.scenario));
  },
});
