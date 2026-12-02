import { describe, expect, it } from 'vitest';
import { SCENARIO_START, initialScenario, stepScenario, viewOf, type ScenarioEvent } from './scenario';

const run = (...events: ScenarioEvent[]) => events.reduce(stepScenario, initialScenario());

describe('scenario grade chain', () => {
  it('starts at C with a 0.031% grade fee, unfrozen', () => {
    expect(viewOf(initialScenario())).toEqual({
      grade: { kind: 'graded', notch: 7, letter: 'C' },
      feePips: 310,
      pending: null,
      freeze: { state: 'live' },
    });
  });

  it('downgrades at once at 65% vol', () => {
    const v = viewOf(run({ type: 'snapshot', vol: 0.65 }));
    expect(v.grade).toEqual({ kind: 'graded', notch: 10, letter: 'D' });
    expect(v.pending).toBeNull();
  });

  it('holds D with A pending at 5% vol, then lands A after 5 days', () => {
    const pending = run({ type: 'snapshot', vol: 0.65 }, { type: 'snapshot', vol: 0.05 });
    expect(viewOf(pending).grade).toMatchObject({ letter: 'D' });
    expect(viewOf(pending).pending).toEqual({ notch: 1, eligibleAt: SCENARIO_START + 432_000, estimate: false });

    const landed = stepScenario(stepScenario(pending, { type: 'advance' }), { type: 'refresh' });
    expect(viewOf(landed)).toMatchObject({ grade: { letter: 'A' }, feePips: 100, pending: null });
  });

  it('keeps the pending upgrade until a refresh, not on time alone', () => {
    const waited = run({ type: 'snapshot', vol: 0.65 }, { type: 'snapshot', vol: 0.05 }, { type: 'advance' });
    expect(viewOf(waited).grade).toMatchObject({ letter: 'D' });
  });

  it('is deterministic', () => {
    const events: ScenarioEvent[] = [{ type: 'snapshot', vol: 0.65 }, { type: 'advance' }, { type: 'refresh' }];
    expect(run(...events)).toEqual(run(...events));
  });
});

describe('scenario freeze chain', () => {
  it('goes lag, refresh, frozen, resolve, cleared, refresh, live', () => {
    const lagged = run({ type: 'lag' });
    expect(viewOf(lagged).freeze).toMatchObject({ state: 'freezing', conditions: [{ code: 'sampling-lag' }] });

    const frozen = stepScenario(lagged, { type: 'refresh' });
    expect(viewOf(frozen).freeze).toMatchObject({ state: 'frozen' });

    const cleared = stepScenario(frozen, { type: 'resolve' });
    expect(viewOf(cleared).freeze).toEqual({ state: 'cleared', cause: 'resolved' });

    expect(viewOf(stepScenario(cleared, { type: 'refresh' })).freeze).toEqual({ state: 'live' });
  });

  it('keeps sampling current while advancing and lagging once sampling stops', () => {
    expect(viewOf(run({ type: 'advance' })).freeze).toEqual({ state: 'live' });
    expect(viewOf(run({ type: 'lag' }, { type: 'advance' })).freeze).toMatchObject({ state: 'freezing' });
  });
});
