import { parseAbi } from 'viem';

const assetState = '(uint80 lastRound, uint32 samples, uint128 lastPrice, uint128 variance, int128 covariance)';

export const hookAbi = parseAbi([
  'function RISK_READER() view returns (address)',
  'function REGISTRY() view returns (address)',
  'function QUOTE() view returns (address)',
  'function SEATS() view returns (address)',
  'function TICK_SPACING() view returns (int24)',
  'function feeByNotch(uint8 notch) view returns (uint24)',
  'function poolKeyOf(address basket) view returns ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks))',
]);

export const oracleAbi = parseAbi([
  'function riskOf(address basket) view returns (uint8 notch, bool frozen)',
  'function basketSigma(address basket) view returns (uint256 sigma, int256 beta)',
  'function moments(address token) view returns (uint256 variance, int256 beta, uint256 idio)',
  'function marketVariance() view returns (uint256)',
  `function marketState() view returns (${assetState})`,
  `function assetState(address feed) view returns (${assetState})`,
  'function feedOf(address token) view returns (address)',
  'function lastDay() view returns (uint40)',
  'function assets() view returns (address[])',
]);

export const vaultAbi = parseAbi(['function legs() view returns (address[] tokens, uint256[] units)', 'function owed(address token, address account) view returns (uint256)']);

export const factoryAbi = parseAbi([
  'function basketCount() view returns (uint256)',
  'function basketAt(uint256 index) view returns (address)',
  'function isBasket(address token) view returns (bool)',
  'function basketInitCodeHash(string name, string symbol, address[] legs, uint256[] units) pure returns (bytes32)',
]);

export const seatAbi = parseAbi([
  'function manager(address basket) view returns (address)',
  'function auction(address basket) view returns ((address bidder, uint40 end, uint256 amount))',
  'function term(address basket) view returns ((address manager, uint40 end))',
  'function refunds(address bidder) view returns (uint256)',
  'function minRent(uint8 notch) view returns (uint256)',
  'function lvrRent(address basket) view returns (uint256)',
  'function AUCTION_DURATION() view returns (uint40)',
  'function TERM_DURATION() view returns (uint40)',
]);

export const poolManagerAbi = parseAbi([
  'function balanceOf(address owner, uint256 id) view returns (uint256)',
  'function isOperator(address owner, address operator) view returns (bool)',
]);

export const stateViewAbi = parseAbi([
  'function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)',
  'function getLiquidity(bytes32 poolId) view returns (uint128)',
]);

export const quoterAbi = parseAbi([
  'function quoteExactInputSingle(((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) poolKey, bool zeroForOne, uint128 exactAmount, bytes hookData) params) returns (uint256 amountOut, uint256 gasEstimate)',
]);

export const tokenAbi = parseAbi([
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function paused() view returns (bool)',
  'function oraclePaused() view returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
]);

export const permit2Abi = parseAbi(['function allowance(address user, address token, address spender) view returns (uint160 amount, uint48 expiration, uint48 nonce)']);

export const feedAbi = parseAbi([
  'function decimals() view returns (uint8)',
  'function getRoundData(uint80 roundId) view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
  'function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
]);

export const positionsAbi = parseAbi([
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function getPositionLiquidity(uint256 tokenId) view returns (uint128)',
  'function getPoolAndPositionInfo(uint256 tokenId) view returns ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) poolKey, uint256 info)',
]);
