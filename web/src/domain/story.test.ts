import { describe, expect, it } from 'vitest';
import { feeOf, calibratedFeeSchedule } from './fee';
import { storyOf } from './story';

const step = (id: string) => {
  const found = storyOf().find((s) => s.id === id);
  if (!found) throw new Error(`no step ${id}`);
  return found;
};

describe('story steps', () => {
  it('has the six steps in order', () => {
    expect(storyOf().map((s) => s.id)).toEqual(['pain', 'observe', 'grade', 'fee', 'storm', 'freeze']);
  });

  it('charges calm and wild weeks the same fixed fee', () => {
    const [calm, wild] = step('pain').frames;
    expect(wild?.vol).toBeGreaterThan(calm?.vol ?? 1);
    expect(wild?.view.feePips).toBe(calm?.view.feePips);
  });

  it('grades the calm basket C at the calibrated fee', () => {
    const [frame] = step('fee').frames;
    expect(frame?.vol).toBe(0.24);
    expect(frame?.view.grade).toMatchObject({ letter: 'C' });
    expect(frame?.view.feePips).toBe(feeOf(calibratedFeeSchedule, 7));
  });

  it('downgrades at once in a storm, holds D with A pending in the calm, then lands A', () => {
    const [storm, calm, landed] = step('storm').frames;
    expect(storm?.view.grade).toMatchObject({ letter: 'D' });
    expect(storm?.view.feePips).toBe(feeOf(calibratedFeeSchedule, 10));
    expect(calm?.view.grade).toMatchObject({ letter: 'D' });
    expect(calm?.view.pending).toMatchObject({ notch: 1 });
    expect(calm?.remaining).toBe(432_000);
    expect(landed?.view).toMatchObject({ grade: { letter: 'A' }, pending: null });
  });

  it('pauses on a stale feed and resumes after the refresh that follows the fix', () => {
    expect(step('freeze').frames.map((f) => f.view.freeze.state)).toEqual(['freezing', 'frozen', 'cleared', 'live']);
  });
});
