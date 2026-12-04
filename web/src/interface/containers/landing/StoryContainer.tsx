'use client';

import { useState } from 'react';
import { daysText } from '../../../domain/display';
import { calibratedFeeSchedule, feeOf, feeText } from '../../../domain/fee';
import { reasonText } from '../../../domain/freeze';
import { letterOf } from '../../../domain/grade';
import { storyOf, type StoryFrame as DomainFrame, type StoryStep } from '../../../domain/story';
import { useStoryPin } from '../../motion/useStoryPin';
import { STORY_COPY } from '../../ui/organisms/landing/storyCopy';
import type { StoryFrameProps } from '../../ui/organisms/landing/StoryFrame/StoryFrame';
import { StoryStage, type StoryStageStep } from '../../ui/organisms/landing/StoryStage/StoryStage';

const volText = (vol: number): string => `${Math.round(vol * 100)}%`;

function propsOf(step: StoryStep, { vol, view, remaining }: DomainFrame): StoryFrameProps {
  const shows = new Set(step.shows);
  const fee = view.feePips === null ? undefined : feeText(view.feePips);
  const { pending, freeze } = view;
  const [reason] = freeze.state === 'frozen' || freeze.state === 'freezing' ? reasonText(freeze.conditions[0] ?? { code: 'sampling-lag' }) : [];
  return {
    vol: shows.has('vol') ? volText(vol) : undefined,
    grade: shows.has('grade') ? view.grade : undefined,
    fee: shows.has('fee') ? fee : undefined,
    pending: shows.has('pending') && pending !== null && remaining !== null ? { letter: letterOf(pending.notch), percent: feeText(feeOf(calibratedFeeSchedule, pending.notch)), remaining: daysText(remaining) } : undefined,
    freeze: shows.has('freeze') ? { state: freeze.state, reason } : undefined,
  };
}

function summaryOf({ vol, grade, fee, freeze }: StoryFrameProps): string {
  const parts: string[] = [];
  if (vol) parts.push(`${vol} volatility`);
  if (grade?.kind === 'graded') parts.push(`grade ${grade.letter}`);
  if (fee) parts.push(`fee ${fee}`);
  if (freeze?.state === 'frozen') parts.push('swaps paused, LP exits open');
  return parts.join(', ');
}

export const stageStepsOf = (steps: readonly StoryStep[]): StoryStageStep[] =>
  steps.map((step) => ({
    ...STORY_COPY[step.id],
    id: step.id,
    frames: step.frames.map((frame) => {
      const props = propsOf(step, frame);
      return { label: frame.label, props, summary: summaryOf(props) };
    }),
  }));

const STEPS = stageStepsOf(storyOf());

export function StoryContainer() {
  const [step, setStep] = useState(0);
  const [frame, setFrame] = useState(0);
  const goTo = (next: number) => {
    setStep(next);
    setFrame(0);
  };
  const ref = useStoryPin(STEPS.length, goTo);
  return (
    <div ref={ref}>
      <StoryStage steps={STEPS} step={step} frame={frame} onStep={goTo} onFrame={setFrame} />
    </div>
  );
}
