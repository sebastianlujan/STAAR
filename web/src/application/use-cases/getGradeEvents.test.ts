import { describe, expect, it } from 'vitest';
import { createFakeRisk } from '../testing/fakes';
import { getGradeEvents } from './getGradeEvents';

const basket = '0x0000000000000000000000000000000000000001';

describe('getGradeEvents', () => {
  it('reports unavailable when the port cannot supply history', async () => {
    expect(await getGradeEvents({ risk: createFakeRisk() }, basket, '1M')).toEqual({ status: 'unavailable' });
  });

  it('returns the events when live', async () => {
    const result = await getGradeEvents({ risk: createFakeRisk({ gradeHistory: 'live' }) }, basket, '1M');
    expect(result).toEqual({ status: 'ready', events: [] });
  });
});
