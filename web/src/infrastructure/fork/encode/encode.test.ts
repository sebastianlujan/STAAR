import { describe, expect, it } from 'vitest';
import type { Address } from '../../../domain/types';
import type { PoolKey } from '../poolKey';
import vectors from './vectors.json';
import * as starr from './starr';
import * as uniswap from './uniswap';

const VAULT: Address = '0x597A464a710a6A2729831c860C4cF62dd1eB8059';
const USDG: Address = '0x5fc5360d0400a0fd4f2af552add042d716f1d168';
const SEAT: Address = '0xA2F0B07169E887Bd949B099d6017091c105Eb90A';
const ME: Address = '0x00000000000000000000000000000000000000a1';
const KEY: PoolKey = { currency0: VAULT, currency1: USDG, fee: 0x800000, tickSpacing: 60, hooks: '0x297F80D1757667Fc78E8AEa97dD5DcD6ACaeA0C4' };
const DEADLINE = 1_900_000_000n;
const base = { positionManager: '0x58daec3116aae6d93017baaea7749052e8a04fa7', key: KEY, deadline: DEADLINE } as const;

// vectors.json is cast calldata / cast abi-encode output for the same inputs
describe('encoders match cast', () => {
  it('encodes the V4_SWAP layout with minHopPriceX36', () => {
    const tx = uniswap.encodeSwapExactIn({ router: '0x8876789976decbfcbbbe364623c63652db8c0904', key: KEY, zeroForOne: true, amountIn: 1_000_000n, minOut: 990_000n, deadline: DEADLINE });
    expect(tx.data).toBe(vectors.swap);
  });

  it('encodes position manager actions', () => {
    const mint = uniswap.encodeMintPosition({ ...base, tickLower: -600, tickUpper: 600, liquidity: 5_000_000n, amount0Max: 1_000_000n, amount1Max: 2_000_000n, owner: ME });
    const exit = { ...base, tokenId: 7n, amount0Min: 1n, amount1Min: 2n, recipient: ME };
    expect(mint.data).toBe(vectors.mint);
    expect(uniswap.encodeDecreaseLiquidity({ ...exit, liquidity: 2_500_000n }).data).toBe(vectors.decrease);
    expect(uniswap.encodeBurnPosition(exit).data).toBe(vectors.burn);
  });

  it('encodes approvals', () => {
    expect(uniswap.erc20Approve(USDG, '0x000000000022D473030F116dDEE9F6B43aC78BA3', 1000n).data).toBe(vectors.erc20Approve);
    expect(uniswap.permit2Approve('0x000000000022D473030F116dDEE9F6B43aC78BA3', USDG, '0x8876789976decbfcbbbe364623c63652db8c0904', 1000n, 1_900_000_000).data).toBe(vectors.permit2Approve);
  });

  it('encodes vault calls', () => {
    expect(starr.encodeVaultMint(VAULT, 5n, ME).data).toBe(vectors.vaultMint);
    expect(starr.encodeVaultRedeem(VAULT, 5n, ME).data).toBe(vectors.vaultRedeem);
    expect(starr.encodeVaultClaim(VAULT, USDG, ME).data).toBe(vectors.vaultClaim);
  });

  it('encodes seat, operator and oracle calls to their targets', () => {
    const calls = [starr.encodeBid(SEAT, VAULT, 10_000_000n), starr.encodeSettle(SEAT, VAULT), starr.encodeDrip(SEAT, VAULT), starr.encodeClaimFees(SEAT, USDG, 42n), starr.encodeWithdrawRefund(SEAT)];
    expect(calls.map((c) => c.data)).toEqual([vectors.bid, vectors.settle, vectors.drip, vectors.claimFees, vectors.withdrawRefund]);
    expect(calls.every((c) => c.to === SEAT)).toBe(true);
    expect(starr.encodeSetOperator('0x8366a39CC670B4001A1121B8F6A443A643e40951', SEAT).data).toBe(vectors.setOperator);
    expect(starr.encodePoke('0x9505E8B8546cC9015B2c015826d25821CC48C153', VAULT).data).toBe(vectors.poke);
  });
});
