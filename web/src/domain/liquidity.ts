const Q96 = 1n << 96n;
const MAX_UINT256 = (1n << 256n) - 1n;
const STEPS: readonly (readonly [bigint, bigint])[] = [
  [0x2n, 0xfff97272373d413259a46990580e213an],
  [0x4n, 0xfff2e50f5f656932ef12357cf3c7fdccn],
  [0x8n, 0xffe5caca7e10e4e61c3624eaa0941cd0n],
  [0x10n, 0xffcb9843d60f6159c9db58835c926644n],
  [0x20n, 0xff973b41fa98c081472e6896dfb254c0n],
  [0x40n, 0xff2ea16466c96a3843ec78b326b52861n],
  [0x80n, 0xfe5dee046a99a2a811c461f1969c3053n],
  [0x100n, 0xfcbe86c7900a88aedcffc83b479aa3a4n],
  [0x200n, 0xf987a7253ac413176f2b074cf7815e54n],
  [0x400n, 0xf3392b0822b70005940c7a398e4b70f3n],
  [0x800n, 0xe7159475a2c29b7443b29c7fa6e889d9n],
  [0x1000n, 0xd097f3bdfd2022b8845ad8f792aa5825n],
  [0x2000n, 0xa9f746462d870fdf8a65dc1f90e061e5n],
  [0x4000n, 0x70d869a156d2a1b890bb3df62baf32f7n],
  [0x8000n, 0x31be135f97d08fd981231505542fcfa6n],
  [0x10000n, 0x9aa508b5b7a84e1c677de54f3e99bc9n],
  [0x20000n, 0x5d6af8dedb81196699c329225ee604n],
  [0x40000n, 0x2216e584f5fa1ea926041bedfe98n],
  [0x80000n, 0x48a170391f7dc42444e8fa2n],
];

export function sqrtRatioAtTick(tick: number): bigint {
  const abs = BigInt(Math.abs(tick));
  let ratio = (abs & 1n) !== 0n ? 0xfffcb933bd6fad37aa2d162d1a594001n : 1n << 128n;
  for (const [bit, factor] of STEPS) if ((abs & bit) !== 0n) ratio = (ratio * factor) >> 128n;
  if (tick > 0) ratio = MAX_UINT256 / ratio;
  return (ratio >> 32n) + (ratio % (1n << 32n) === 0n ? 0n : 1n);
}

export const isInRange = (tick: number, tickLower: number, tickUpper: number): boolean => tick >= tickLower && tick < tickUpper;

const forAmount0 = (a: bigint, b: bigint, amount0: bigint): bigint => (amount0 * ((a * b) / Q96)) / (b - a);
const forAmount1 = (a: bigint, b: bigint, amount1: bigint): bigint => (amount1 * Q96) / (b - a);

export function liquidityForAmounts(sqrtPriceX96: bigint, tickLower: number, tickUpper: number, amount0: bigint, amount1: bigint): bigint {
  const [a, b] = [sqrtRatioAtTick(tickLower), sqrtRatioAtTick(tickUpper)];
  if (sqrtPriceX96 <= a) return forAmount0(a, b, amount0);
  if (sqrtPriceX96 >= b) return forAmount1(a, b, amount1);
  const [low, high] = [forAmount0(sqrtPriceX96, b, amount0), forAmount1(a, sqrtPriceX96, amount1)];
  return low < high ? low : high;
}

export const MAX_UINT128 = (1n << 128n) - 1n;
const MAX_TICK = 887_272;

// null width is the full range, otherwise width counts tick spacings each side of the current tick
export function rangeAround(tick: number, spacing: number, width: number | null): { tickLower: number; tickUpper: number } {
  if (width === null) return { tickLower: Math.ceil(-MAX_TICK / spacing) * spacing, tickUpper: Math.floor(MAX_TICK / spacing) * spacing };
  const centre = Math.floor(tick / spacing) * spacing;
  return { tickLower: centre - width * spacing, tickUpper: centre + (width + 1) * spacing };
}

const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const ZERO_TOPIC = `0x${'0'.repeat(64)}`;
export type ReceiptLog = { address: string; topics: readonly string[] };

// a mint is the position manager's ERC-721 Transfer from the zero address; ERC-20 Transfers have 3 topics
export function mintedTokenId(logs: readonly ReceiptLog[], positionManager: string): bigint | null {
  const mint = logs.find(({ address, topics }) => address.toLowerCase() === positionManager.toLowerCase() && topics.length === 4 && topics[0] === TRANSFER_TOPIC && topics[1] === ZERO_TOPIC);
  return mint?.topics[3] === undefined ? null : BigInt(mint.topics[3]);
}

const signed24 = (value: bigint): number => Number(BigInt.asIntN(24, value));

// PositionInfo packs poolId (200 bits), tickUpper, tickLower and the subscriber flag, high to low
export const positionRange = (info: bigint): { tickLower: number; tickUpper: number } => ({ tickLower: signed24(info >> 8n), tickUpper: signed24(info >> 32n) });
