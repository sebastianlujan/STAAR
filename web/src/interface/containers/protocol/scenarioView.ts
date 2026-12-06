import { calibratedFeeSchedule, feeOf, feeText } from '../../../domain/fee';
import { letterOf } from '../../../domain/grade';
import { SCENARIO_START, viewOf, type ScenarioState } from '../../../domain/scenario';
import type { ScenarioSimulatorProps } from '../../ui/organisms/protocol/ScenarioSimulator/ScenarioSimulator';
import { formatRemaining } from '../../format';

type View = Pick<ScenarioSimulatorProps, 'grade' | 'fee' | 'freeze' | 'pending' | 'elapsed'>;

export function scenarioViewOf(state: ScenarioState): View {
  const { grade, feePips, pending, freeze } = viewOf(state);
  return {
    grade: grade.kind === 'graded' ? grade.letter : 'Not graded',
    fee: feePips === null ? 'n/a' : feeText(feePips),
    freeze: freeze.state,
    pending: pending && { letter: letterOf(pending.notch), percent: feeText(feeOf(calibratedFeeSchedule, pending.notch)), remaining: formatRemaining(Math.max(0, pending.eligibleAt - state.now)) },
    elapsed: `${Math.round((state.now - SCENARIO_START) / 86_400)} days`,
  };
}
