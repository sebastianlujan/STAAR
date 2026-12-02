import { initialScenario, stepScenario, viewOf, type ScenarioEvent, type ScenarioState, type ScenarioView } from './scenario';
import type { Seconds } from './types';

export type StoryId = 'pain' | 'observe' | 'grade' | 'fee' | 'storm' | 'freeze';
export type Shown = 'vol' | 'grade' | 'fee' | 'pending' | 'freeze';
export type StoryFrame = { label: string; vol: number; view: ScenarioView; remaining: Seconds | null };
export type StoryStep = { id: StoryId; shows: readonly Shown[]; frames: readonly StoryFrame[] };

const STORM_VOL = 0.65;
const QUIET_VOL = 0.05;

const after = (state: ScenarioState, ...events: ScenarioEvent[]): ScenarioState => events.reduce(stepScenario, state);

function frameOf(label: string, state: ScenarioState): StoryFrame {
  const view = viewOf(state);
  return { label, vol: state.vol, view, remaining: view.pending === null ? null : view.pending.eligibleAt - state.now };
}

export function storyOf(): readonly StoryStep[] {
  const start = initialScenario();
  const storm = after(start, { type: 'snapshot', vol: STORM_VOL });
  const calm = after(storm, { type: 'snapshot', vol: QUIET_VOL });
  const lagged = after(start, { type: 'lag' });
  const frozen = after(lagged, { type: 'refresh' });
  const cleared = after(frozen, { type: 'resolve' });
  return [
    // a fixed fee is the starting fee at every volatility, which is the problem
    { id: 'pain', shows: ['vol', 'fee'], frames: [frameOf('Calm week', start), { ...frameOf('Wild week', start), vol: STORM_VOL }] },
    { id: 'observe', shows: ['vol'], frames: [frameOf('Daily returns', start)] },
    { id: 'grade', shows: ['vol', 'grade'], frames: [frameOf('Graded', start)] },
    { id: 'fee', shows: ['vol', 'grade', 'fee'], frames: [frameOf('Fee set', start)] },
    {
      id: 'storm',
      shows: ['vol', 'grade', 'fee', 'pending'],
      frames: [frameOf('Storm', storm), frameOf('Calm returns', calm), frameOf('Five days later', after(calm, { type: 'advance' }, { type: 'refresh' }))],
    },
    {
      id: 'freeze',
      shows: ['grade', 'fee', 'freeze'],
      frames: [frameOf('Feed goes stale', lagged), frameOf('Grade refreshed', frozen), frameOf('Data resolved', cleared), frameOf('Swaps resume', after(cleared, { type: 'refresh' }))],
    },
  ];
}
