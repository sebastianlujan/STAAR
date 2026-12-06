import { encodeAbiParameters, hexToBigInt, keccak256, numberToHex } from 'viem';
import { describe, expect, it } from 'vitest';
import type { Address, Hex, Notch } from '../../domain/types';
import { seatAbi } from './abi';
import { createForkClient } from './client';
import { RISKS_SLOT, SEATS_SLOT, allowedSlots, createForkStorage } from './storage';
import { createFakeChain, type Call } from './testing/fakeChain';

const addr = (n: number): Address => `0x${n.toString(16).padStart(40, '0')}`;
const [BASKET, ORACLE, SEAT, MANAGER] = [addr(0xb01), addr(0xc1), addr(0x5ea), addr(0xca1)];
const NOW = 1_796_212_800n;
const BLOCK = 50n;
const HOUR = 3600n;

const slotOf = (mapping: bigint, offset = 0n): Hex =>
  numberToHex(hexToBigInt(keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [BASKET, mapping]))) + offset, { size: 32 });
const word = (value: bigint): Hex => numberToHex(value, { size: 32 });
const riskWord = (plusOne: bigint, frozen: boolean, pokedAt: bigint, pendingNotch = 0n, pendingSince = 0n): Hex =>
  word(plusOne | (frozen ? 1n << 8n : 0n) | (pendingNotch << 16n) | (pendingSince << 24n) | (pokedAt << 64n));

type World = { risk?: Hex; riskOf?: readonly [number, boolean]; term?: { manager: Address; end: number }; words?: Record<string, Hex> };

function setup({ risk = word(0n), riskOf = [11, true], term = { manager: addr(0), end: 0 }, words = {} }: World) {
  const slots: Record<string, Hex> = { [`${ORACLE}:${slotOf(RISKS_SLOT)}`]: risk, ...words };
  const chain = createFakeChain({
    abis: [seatAbi],
    block: () => ({ number: BLOCK, timestamp: NOW }),
    answer: (_call: Call) => term,
    storage: (address, slot) => slots[`${address.toLowerCase()}:${slot}`] ?? word(0n),
  });
  const at = { block: BLOCK, now: Number(NOW), onchain: { notch: riskOf[0] as Notch, frozen: riskOf[1] } };
  return { at, storage: createForkStorage({ client: createForkClient(chain.transport), oracle: ORACLE, seat: SEAT }), requests: chain.requests };
}

const readRisk = ({ storage, at }: ReturnType<typeof setup>) => storage.readRisk(BASKET, at);
const readRent = ({ storage }: ReturnType<typeof setup>) => storage.readRent(BASKET, BLOCK);

describe('risk storage', () => {
  it('decodes a grade that agrees with riskOf', async () => {
    const { storage, at } = setup({ risk: riskWord(8n, false, NOW - 100n, 5n, NOW - 50n), riskOf: [7, false] });
    expect(await storage.readRisk(BASKET, at)).toEqual({ notch: 7, frozen: false, pendingNotch: 5, pendingSince: Number(NOW - 50n), pokedAt: Number(NOW - 100n) });
  });

  it('accepts a stale grade, which riskOf reads as frozen', async () => {
    const { storage, at } = setup({ risk: riskWord(8n, false, NOW - 26n * HOUR), riskOf: [7, true] });
    expect(await storage.readRisk(BASKET, at)).toMatchObject({ notch: 7, frozen: false });
  });

  it('returns null when the slot disagrees with riskOf', async () => {
    expect(await readRisk(setup({ risk: riskWord(8n, false, NOW - 100n), riskOf: [5, false] }))).toBeNull();
    expect(await readRisk(setup({ risk: riskWord(8n, false, NOW - 100n), riskOf: [7, true] }))).toBeNull();
    expect(await readRisk(setup({ risk: riskWord(14n, false, NOW - 100n), riskOf: [13, false] }))).toBeNull();
  });

  it('reads an empty slot as never poked only when riskOf says so', async () => {
    expect(await readRisk(setup({ riskOf: [11, true] }))).toMatchObject({ notch: null });
    expect(await readRisk(setup({ riskOf: [7, false] }))).toBeNull();
  });
});

describe('rent storage', () => {
  const termWord = word(hexToBigInt(MANAGER) | (5000n << 160n));
  const rent = (amount: bigint, donated: bigint): Record<string, Hex> => ({
    [`${SEAT}:${slotOf(SEATS_SLOT, 2n)}`]: termWord,
    [`${SEAT}:${slotOf(SEATS_SLOT, 3n)}`]: word(amount),
    [`${SEAT}:${slotOf(SEATS_SLOT, 4n)}`]: word(donated),
    [`${SEAT}:${slotOf(SEATS_SLOT, 5n)}`]: word(7n),
    [`${SEAT}:${slotOf(SEATS_SLOT, 6n)}`]: word(1234n),
  });
  const term = { manager: MANAGER, end: 5000 };

  it('decodes the rent fields of a term that matches term()', async () => {
    expect(await readRent(setup({ term, words: rent(100n, 40n) }))).toEqual({ amount: 100n, donated: 40n, carry: 7n, lastDrip: 1234 });
  });

  it('returns null when the term word or the donated amount is inconsistent', async () => {
    expect(await readRent(setup({ term: { manager: MANAGER, end: 5001 }, words: rent(100n, 40n) }))).toBeNull();
    expect(await readRent(setup({ term, words: rent(100n, 101n) }))).toBeNull();
  });

  it('knows the rent is zero before any settle, without reading the rent slots', async () => {
    const { storage, requests } = setup({});
    expect(await storage.readRent(BASKET, BLOCK)).toEqual({ amount: 0n, donated: 0n, carry: 0n, lastDrip: 0 });
    expect(requests.filter((r) => r.method === 'eth_getStorageAt')).toHaveLength(0);
  });
});

describe('storage allowlist', () => {
  it('lists the risk word and the seat term and rent words of one basket, nothing else', async () => {
    const allowed = allowedSlots({ oracle: ORACLE, seat: SEAT }, BASKET);
    expect(allowed.size).toBe(6);
    const { storage, requests, at } = setup({ term: { manager: MANAGER, end: 5000 } });
    await storage.readRisk(BASKET, at);
    await storage.readRent(BASKET, BLOCK);
    const asked = requests.filter((r) => r.method === 'eth_getStorageAt').map((r) => `${String(r.params[0]).toLowerCase()}:${r.params[1]}`);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((key) => allowed.has(key))).toBe(true);
  });
});
