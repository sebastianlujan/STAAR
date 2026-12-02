export const DAY = 86_400n;
const GRID_OFFSET = 75_900n;

export const gridTime = (day: bigint): bigint => day * DAY + GRID_OFFSET;

export const dayOf = (time: bigint): bigint => time / DAY;

// (day + 4) % 7 is 0 on Sunday and 6 on Saturday
const dayOfWeek = (day: bigint): bigint => (day + 4n) % 7n;

export const isWeekday = (day: bigint): boolean => {
  const dow = dayOfWeek(day);
  return dow !== 0n && dow !== 6n;
};

export const weekdayFrom = (day: bigint): bigint => {
  let weekday = day;
  while (!isWeekday(weekday)) weekday += 1n;
  return weekday;
};

export const nextWeekday = (day: bigint): bigint => weekdayFrom(day + 1n);

export const readyDays = (first: bigint, now: bigint): bigint[] => {
  const days: bigint[] = [];
  for (let day = first; gridTime(day) <= now; day = nextWeekday(day)) days.push(day);
  return days;
};

const HOUR = 3_600n;

// Mirrors the oracle's _maxAge: markets are closed on Saturday, Sunday and Monday's grid
export const maxAge = (now: bigint): bigint => {
  const dow = dayOfWeek(dayOf(now));
  return dow === 6n || dow === 0n || dow === 1n ? 73n * HOUR : 25n * HOUR;
};
