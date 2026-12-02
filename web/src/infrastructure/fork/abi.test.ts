import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toFunctionSelector, type Abi } from 'viem';
import { describe, expect, it } from 'vitest';
import * as abis from './abi';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
// cast sig 'getRoundData(uint80)' and 'term(address)', which the docs list only by name
const CAST = '0x9a6fc8f5 0x0bb40bbd';
const SOURCES = read('../../../../docs/frontend.md') + read('../../../grade-card/chain.mjs') + CAST;

describe('fork ABIs', () => {
  it.each(Object.entries(abis))('%s selectors match docs/frontend.md or the grade card', (_name, abi: Abi) => {
    const missing = abi.flatMap((item) => (item.type === 'function' ? [toFunctionSelector(item)] : [])).filter((selector) => !SOURCES.includes(selector));
    expect(missing).toEqual([]);
  });
});
