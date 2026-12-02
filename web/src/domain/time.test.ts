import { describe, expect, it } from 'vitest';
// @ts-expect-error the prototype module ships no types
import * as model from '../../grade-card/model.mjs';
import { agoText, dayOf, dowOf, gridTime, isLagging, isMarketOpen, maxFeedAge, weekdayFrom } from './time';

const H = 3600;
const THU = 20783;
const MON = 20787;
const TUE_NOON = (MON + 1) * 86400 + 12 * H;

describe('time', () => {
  it('maps days to weekdays, 0 is Sunday', () => {
    expect([THU, MON].map(dowOf)).toEqual([4, 1]);
    expect(dayOf(TUE_NOON)).toBe(MON + 1);
    expect([MON - 2, MON - 1, MON].map(weekdayFrom)).toEqual([MON, MON, MON]);
  });

  it('starts the sampling lag at the second ready weekday', () => {
    const tue = gridTime(MON + 1);
    expect([isLagging(MON - 3, tue - 1), isLagging(MON - 3, tue)]).toEqual([false, true]);
    expect([isLagging(THU, gridTime(MON) - 1), isLagging(THU, gridTime(MON))]).toEqual([false, true]);
  });

  it('allows 73h from Saturday to Monday and 25h otherwise', () => {
    expect(maxFeedAge(TUE_NOON)).toBe(25 * H);
    expect(maxFeedAge(MON * 86400 + 10 * H)).toBe(73 * H);
  });

  it('reads the age as just now, seconds, then minutes', () => {
    expect([0, 4.9, 12.7, 185].map(agoText)).toEqual(['just now', 'just now', '12 s ago', '3 min ago']);
  });

  it('opens on weekdays from 13:30 to 20:00 UTC', () => {
    const at = (day: number, h: number) => day * 86400 + h * H;
    expect([isMarketOpen(at(MON, 13.4)), isMarketOpen(at(MON, 13.5)), isMarketOpen(at(MON, 19.99)), isMarketOpen(at(MON, 20))]).toEqual([false, true, true, false]);
    expect(isMarketOpen(at(MON - 1, 15))).toBe(false);
  });

  it('matches the prototype across a sweep of days and times', () => {
    for (let day = THU; day < THU + 14; day++) {
      expect(model.dowOf(day)).toBe(dowOf(day));
      expect(model.weekdayFrom(day)).toBe(weekdayFrom(day));
      for (const h of [0, 9, 21.1, 23.9]) {
        const now = day * 86400 + h * H;
        expect(model.maxFeedAge(now)).toBe(maxFeedAge(now));
        expect(model.isLagging(THU, now)).toBe(isLagging(THU, now));
      }
    }
  });
});
