import { describe, expect, it } from 'vitest';
import { initialScenario, stepScenario } from '../../../domain/scenario';
import { scenarioViewOf } from './scenarioView';

describe('scenarioViewOf', () => {
  it('starts at C with the 0.031% fee', () => {
    expect(scenarioViewOf(initialScenario())).toMatchObject({ grade: 'C', fee: '0.031%', freeze: 'live', pending: null, elapsed: '0 days' });
  });

  it('shows a pending upgrade, then grades A once 5 days pass and a refresh lands', () => {
    const calm = stepScenario(initialScenario(), { type: 'snapshot', vol: 0.1 });
    expect(scenarioViewOf(calm)).toMatchObject({ grade: 'C', pending: { letter: 'A' } });
    const refreshed = stepScenario(stepScenario(calm, { type: 'advance' }), { type: 'refresh' });
    expect(scenarioViewOf(refreshed)).toMatchObject({ grade: 'A', fee: '0.010%', pending: null });
  });
});
