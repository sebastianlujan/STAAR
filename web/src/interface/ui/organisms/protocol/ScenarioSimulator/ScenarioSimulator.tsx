import { Button } from '../../../atoms/Button/Button';
import { Label } from '../../../atoms/Label/Label';
import { StatusPill, type StatusState } from '../../../atoms/StatusPill/StatusPill';
import { Disclosure } from '../../../molecules/Disclosure/Disclosure';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../../../molecules/PendingUpgradeNote/PendingUpgradeNote';
import styles from './ScenarioSimulator.module.css';

export type ScenarioSimulatorProps = {
  vol: number;
  onVol: (vol: number) => void;
  grade: string;
  fee: string;
  freeze: StatusState;
  pending: PendingUpgradeNoteProps | null;
  elapsed: string;
  onSnapshot: () => void;
  onAdvance: () => void;
  onRefresh: () => void;
};

export function ScenarioSimulator({ vol, onVol, grade, fee, freeze, pending, elapsed, onSnapshot, onAdvance, onRefresh }: ScenarioSimulatorProps) {
  return (
    <section aria-label="Scenario simulator">
      <Disclosure
        title={
          <>
            Scenario simulator <Label kind="simulation" />
          </>
        }
        className={styles.section}
      >
        <p className={styles.note}>Runs on the demo engine, never on the chain. Move the volatility, record it, then let days pass to see when the grade and its fee change.</p>
        <label className={styles.slider}>
          <span>Basket volatility</span>
          <input type="range" min={5} max={70} step={1} value={Math.round(vol * 100)} onChange={(event) => onVol(Number(event.target.value) / 100)} />
          <output className={styles.mono}>{Math.round(vol * 100)}%</output>
        </label>
        <div className={styles.actions}>
          <Button variant="ghost" onClick={onSnapshot}>
            Apply snapshot
          </Button>
          <Button variant="ghost" onClick={onAdvance}>
            Advance 5 days
          </Button>
          <Button variant="ghost" onClick={onRefresh}>
            Simulate refresh
          </Button>
        </div>
        <dl className={styles.result}>
          <dt>Grade</dt>
          <dd className={styles.mono}>{grade}</dd>
          <dt>LP fee</dt>
          <dd className={styles.mono}>{fee}</dd>
          <dt>Swaps</dt>
          <dd>
            <StatusPill state={freeze} />
          </dd>
          <dt>Elapsed</dt>
          <dd className={styles.mono}>{elapsed}</dd>
        </dl>
        {pending ? <PendingUpgradeNote {...pending} estimate /> : null}
      </Disclosure>
    </section>
  );
}
