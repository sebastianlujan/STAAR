import { describe, expect, it } from 'vitest';
import { BASKET, createFakePorts, createFakeShortMarket } from '../testing/fakes';
import { quoteShort } from './quoteShort';

describe('quoteShort', () => {
  it('quotes through the port while the capability is preview or live', async () => {
    for (const short of ['preview', 'live'] as const) {
      const result = await quoteShort(createFakePorts({ shortMarket: createFakeShortMarket({ short }) }), BASKET, 1n, 1n);
      expect(result.status).toBe('ok');
    }
  });

  it('reports unavailable without calling the port', async () => {
    const shortMarket = { ...createFakeShortMarket({ short: 'unavailable' }), quoteOpen: async () => Promise.reject(new Error('called')) };
    expect(await quoteShort(createFakePorts({ shortMarket }), BASKET, 1n, 1n)).toEqual({ status: 'unavailable' });
  });
});
