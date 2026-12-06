import { describe, expect, it } from 'vitest';
import { tokenTransfers } from './receipt';
import { receivedIn } from '../../application/use-cases/receiptAmounts';

const topic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const owner = '0x0000000000000000000000000000000000000001' as const;
const pool = '0x0000000000000000000000000000000000000002' as const;
const token = '0x0000000000000000000000000000000000000003' as const;
const word = (value: string) => `0x${value.replace(/^0x/, '').padStart(64, '0')}`;

describe('operation receipt amounts', () => {
  it('reads only ERC20 transfers, excluding NFT transfers and malformed logs', () => {
    const transfer = { address: token, topics: [topic, word(pool), word(owner)], data: word('64') };
    const transfers = tokenTransfers([transfer, { ...transfer, topics: [...transfer.topics, word('7')] }, { ...transfer, data: '0x01' }]);
    expect(transfers).toEqual([{ token, from: pool, to: owner, amount: 100n }]);
    expect(receivedIn({ status: 'confirmed', transfers }, token, owner)).toBe(100n);
    expect(receivedIn({ status: 'reverted', transfers }, token, owner)).toBe(0n);
  });
  it('nets sends and receives for this account and token only', () => {
    expect(receivedIn({ status: 'confirmed', transfers: [{ token, from: pool, to: owner, amount: 100n }, { token, from: owner, to: pool, amount: 30n }, { token: pool, from: pool, to: owner, amount: 200n }] }, token, owner)).toBe(70n);
  });
});
