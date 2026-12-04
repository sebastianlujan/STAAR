import type { ReactNode } from 'react';
import { bandOf } from '../../../../../domain/grade';
import { calibratedFeeSchedule, feeOf, feeText } from '../../../../../domain/fee';
import { GradeBadge } from '../../../atoms/GradeBadge/GradeBadge';
import { Plate } from '../Plate/Plate';
import styles from './LandingPlates.module.css';

const SAMPLES = [
  { sigma: 5n * 10n ** 16n, notch: 1, letter: 'A' },
  { sigma: 15n * 10n ** 16n, notch: 4, letter: 'B' },
  { sigma: 25n * 10n ** 16n, notch: 7, letter: 'C' },
  { sigma: 35n * 10n ** 16n, notch: 10, letter: 'D' },
] as const;

const percent = (notch: (typeof SAMPLES)[number]['notch']) => feeText(feeOf(calibratedFeeSchedule, notch));

export function PlateOne() {
  return (
    <Plate index={1} numeral="I" title="A basket's risk moves. Its fee should too.">
      <p>A basket of tokenized stocks can be calm one week and wild the next. A fee that never changes charges the same for both, so liquidity providers carry the risk the fee ignores.</p>
      <p>STARR reads the basket&apos;s volatility on-chain and turns it into a grade. The grade, not a person, sets the fee.</p>
    </Plate>
  );
}

export function PlateTwo() {
  return (
    <Plate index={2} numeral="II" title="One letter, one grade fee.">
      <p>Every swap pays one grade fee. With no seat holder it goes to the liquidity providers. When a curator holds the seat, the seat holder gets the whole fee as claimable fees.</p>
      <table className={styles.table}>
        <caption className={styles.caption}>Grade, volatility band and grade fee. Fees are Calibrated (LVR study), not final.</caption>
        <thead>
          <tr>
            <th scope="col">Grade</th>
            <th scope="col">Volatility band</th>
            <th scope="col">Grade fee</th>
          </tr>
        </thead>
        <tbody>
          {SAMPLES.map(({ sigma, notch, letter }) => (
            <tr key={letter}>
              <th scope="row">
                <GradeBadge grade={{ kind: 'graded', notch, letter }} />
              </th>
              <td>{bandOf(sigma)[1]}</td>
              <td>{percent(notch)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Plate>
  );
}

export function PlateThree({ children }: { children: ReactNode }) {
  return (
    <Plate index={3} numeral="III" title="See it move.">
      <p>Each step below runs the same grade and freeze rules the app uses, on sample numbers.</p>
      {children}
    </Plate>
  );
}

export function PlateSeven() {
  return (
    <Plate index={7} numeral="VII" title="Seated or not, the grade fee has one owner.">
      <p>Each basket has one seat at a time. A curator bids for it and holds it for one day.</p>
      <table className={styles.table}>
        <caption className={styles.caption}>Who earns what. Rent floors run from 10 to 150 USDG a day by grade.</caption>
        <thead>
          <tr>
            <th scope="col">State</th>
            <th scope="col">Grade fee goes to</th>
            <th scope="col">LPs also earn</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Unseated</th>
            <td>LPs</td>
            <td>Nothing extra</td>
          </tr>
          <tr>
            <th scope="row">Seated</th>
            <td>The seat holder</td>
            <td>The rent, streamed with every swap and liquidity change</td>
          </tr>
        </tbody>
      </table>
    </Plate>
  );
}
