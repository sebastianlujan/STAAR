import { describe, expect, it } from 'vitest';
import { BASKET_REF, createFakePorts } from '../testing/fakes';
import { listProtocol } from './watchProtocol';

describe('listProtocol', () => {
  it('reads oracle health per basket', async () => {
    const ports = createFakePorts();
    ports.marketData.listBaskets = async () => [BASKET_REF];
    const [row] = await listProtocol(ports);
    expect(row?.symbol).toBe(BASKET_REF.symbol);
    expect(row?.health.maxAgeS).toBeGreaterThan(0);
    expect(row?.ladder).toHaveLength(12);
  });

  it('skips a basket whose risk cannot be read', async () => {
    const ports = createFakePorts();
    ports.marketData.listBaskets = async () => [BASKET_REF];
    ports.risk.readRisk = async () => Promise.reject(new Error('down'));
    expect(await listProtocol(ports)).toEqual([]);
  });
});
