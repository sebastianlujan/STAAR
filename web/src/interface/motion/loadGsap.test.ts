import { expect, it } from 'vitest';
import { loadGsap } from './loadGsap';

it('resolves the ScrollTrigger plugin on demand', async () => {
  expect(typeof (await loadGsap()).create).toBe('function');
});
