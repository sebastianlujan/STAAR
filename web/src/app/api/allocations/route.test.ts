import { describe, expect, it, vi } from 'vitest';
vi.mock('../../../infrastructure/analytics/server', () => ({ compareAllocations: vi.fn(async () => ({ status: 'unavailable', reason: 'Not collected' })) }));
import { compareAllocations } from '../../../infrastructure/analytics/server';
import { POST } from './route';

const request = (body: string) => new Request('http://localhost/api/allocations', { method: 'POST', body });
describe('allocation route', () => {
  it('rejects invalid JSON and oversized bodies before computation', async () => {
    expect((await POST(request('{'))).status).toBe(400);
    expect((await POST(request('x'.repeat(4097)))).status).toBe(413);
    expect((await POST(request(JSON.stringify({ source: 'live', basket: '../data', amount: 10 })))).status).toBe(400);
  });
  it('validates a request and returns unavailable with no-store', async () => {
    const response = await POST(request(JSON.stringify({ source: 'demo', basket: '0x0000000000000000000000000000000000000b01', amount: 1000 })));
    expect(compareAllocations).toHaveBeenCalled();
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
