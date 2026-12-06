import { describe, expect, it } from 'vitest';
import { riskOfSnippet } from './integratorSnippet';

describe('riskOfSnippet', () => {
  it('reads riskOf for the basket through viem with the live addresses', () => {
    const code = riskOfSnippet('0x00000000000000000000000000000000000000a1', '0x00000000000000000000000000000000000000b2');
    expect(code).toContain("from 'viem'");
    expect(code).toContain("functionName: 'riskOf'");
    expect(code).toContain("address: '0x00000000000000000000000000000000000000a1'");
    expect(code).toContain("args: ['0x00000000000000000000000000000000000000b2']");
  });
});
