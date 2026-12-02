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
]);

export const vaultAbi = parseAbi(['function legs() view returns (address[] tokens, uint256[] units)']);

export const factoryAbi = parseAbi([
  'function basketCount() view returns (uint256)',
  'function basketAt(uint256 index) view returns (address)',
  'function isBasket(address token) view returns (bool)',
]);

export const seatAbi = parseAbi([
  'function term(address basket) view returns ((address manager, uint40 end))',
]);

export const tokenAbi = parseAbi([
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function paused() view returns (bool)',
  'function oraclePaused() view returns (bool)',
]);

export const feedAbi = parseAbi([
  'function decimals() view returns (uint8)',
  'function getRoundData(uint80 roundId) view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
  'function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
]);
