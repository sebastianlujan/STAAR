import { letterOf } from './grade';
import type { Notch, Seconds } from './types';

export type GradeChange = { t: Seconds; notch: Notch; frozen: boolean };

export type GradeBand = { from: Seconds; to: Seconds; grade: string };
export type Overlays = { bands: readonly GradeBand[]; markers: readonly { t: Seconds; grade: string }[]; frozen: readonly { from: Seconds; to: Seconds }[] };

const gradeOf = (notch: Notch) => letterOf(notch).charAt(0);

export function overlaysOf(events: readonly GradeChange[], start: Seconds, end: Seconds): Overlays {
  const ordered = events.toSorted((a, b) => a.t - b.t);
  const bands: GradeBand[] = [];
  const frozen: { from: Seconds; to: Seconds }[] = [];
  ordered.forEach((event, i) => {
    const to = Math.min(ordered[i + 1]?.t ?? end, end);
    const from = Math.max(event.t, start);
    if (to <= from) return;
    const grade = gradeOf(event.notch);
    const last = bands.at(-1);
    if (last?.grade === grade && last.to === from) bands[bands.length - 1] = { ...last, to };
    else bands.push({ from, to, grade });
    if (event.frozen) frozen.push({ from, to });
  });
  const markers = bands.slice(1).map((band) => ({ t: band.from, grade: band.grade }));
  return { bands, markers, frozen };
}
