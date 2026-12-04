import { StepDots } from '../../../molecules/StepDots/StepDots';
import { StoryFrame, type StoryFrameProps } from '../StoryFrame/StoryFrame';
import styles from './StoryStage.module.css';

export type StoryStageStep = {
  id: string;
  title: string;
  body: string;
  frames: readonly { label: string; summary: string; props: StoryFrameProps }[];
};

export type StoryStageProps = {
  steps: readonly StoryStageStep[];
  step: number;
  frame: number;
  onStep: (step: number) => void;
  onFrame: (frame: number) => void;
};

export function StoryStage({ steps, step, frame, onStep, onFrame }: StoryStageProps) {
  const current = steps[step];
  const shown = current?.frames[frame];
  return (
    <div
      className={styles.stage}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') onStep(Math.min(step + 1, steps.length - 1));
        if (event.key === 'ArrowLeft') onStep(Math.max(step - 1, 0));
      }}
    >
      <div className={styles.live}>
        <StepDots count={steps.length} active={step} onSelect={onStep} />
        {current ? (
          <>
            <p className={styles.eyebrow}>
              Step {step + 1} of {steps.length}
            </p>
            <h3 className={styles.title}>{current.title}</h3>
            <p className={styles.body}>{current.body}</p>
            {current.frames.length > 1 ? (
              <div className={styles.frames} role="group" aria-label="Moments">
                {current.frames.map((f, i) => (
                  <button key={f.label} type="button" className={styles.chip} aria-pressed={i === frame} onClick={() => onFrame(i)}>
                    {f.label}
                  </button>
                ))}
              </div>
            ) : null}
            {shown ? <StoryFrame {...shown.props} /> : null}
          </>
        ) : null}
      </div>
      <ol className={styles.list}>
        {steps.map((s) => (
          <li key={s.id}>
            <strong>{s.title}</strong> {s.body}
            <ul>
              {s.frames.map((f) => (
                <li key={f.label}>
                  {f.label}: {f.summary}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
