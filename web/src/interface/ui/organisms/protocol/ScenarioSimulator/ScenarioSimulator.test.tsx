import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ScenarioSimulator, type ScenarioSimulatorProps } from './ScenarioSimulator';

const noop = () => undefined;
const props: ScenarioSimulatorProps = { vol: 0.24, onVol: noop, grade: 'C', fee: '0.031%', freeze: 'live', pending: null, elapsed: '0 days', onSnapshot: noop, onAdvance: noop, onRefresh: noop };

describe('ScenarioSimulator', () => {
  it('is labelled a simulation and offers the three actions', () => {
    const html = renderToStaticMarkup(<ScenarioSimulator {...props} />);
    expect(html).toContain('simulation');
    expect(['Apply snapshot', 'Advance 5 days', 'Simulate refresh'].every((text) => html.includes(text))).toBe(true);
    expect(html).toContain('24%');
  });

  it('shows the pending grade', () => {
    expect(renderToStaticMarkup(<ScenarioSimulator {...props} pending={{ letter: 'A', percent: '0.010%', remaining: '5 days' }} />)).toContain('Grade A pending');
  });
});
