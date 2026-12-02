import { parseAbi } from 'viem';

const aggregatorV3 = [
  'function decimals() view returns (uint8)',
  'function description() view returns (string)',
  'function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
  'function getRoundData(uint80 roundId) view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
] as const;

export const aggregatorV3Abi = parseAbi(aggregatorV3);

export const mirrorAggregatorAbi = parseAbi([
  ...aggregatorV3,
  'function setRounds(uint80[] ids, int256[] answers, uint256[] updatedAts)',
  'function firstRoundId() view returns (uint80)',
  'function latestRoundId() view returns (uint80)',
  'error MirrorAggregator_OnlyWriter()',
  'error MirrorAggregator_LengthMismatch()',
  'error MirrorAggregator_RoundNotIncreasing(uint80 id)',
  'error MirrorAggregator_InvalidUpdatedAt(uint80 id)',
  'error MirrorAggregator_UnknownRound(uint80 id)',
]);

export const riskOracleAbi = parseAbi([
  'struct AssetState { uint80 lastRound; uint32 samples; uint128 lastPrice; uint128 variance; int128 covariance; }',
  'function sample(uint80[] hints)',
  'function nextDay() view returns (uint40)',
  'function assets() view returns (address[])',
  'function feedOf(address token) view returns (address)',
  'function assetState(address feed) view returns (AssetState)',
  'function marketState() view returns (AssetState)',
  'error StarrRiskOracle_NoDayReady()',
  'error StarrRiskOracle_HintsLength(uint256 expected, uint256 actual)',
  'error StarrRiskOracle_InvalidHint(address feed, uint80 hint)',
  'error StarrRiskOracle_InvalidBasket()',
]);

export const seatAuctionAbi = parseAbi([
  'struct Auction { address bidder; uint40 end; uint256 amount; }',
  'function settle(address basket)',
  'function drip(address basket)',
  'function auction(address basket) view returns (Auction)',
  'error StarrSeatAuction_NoAuction()',
  'error StarrSeatAuction_AuctionNotEnded()',
]);

export const starrHookAbi = parseAbi([
  'function RISK_READER() view returns (address)',
  'function REGISTRY() view returns (address)',
  'function SEATS() view returns (address)',
]);

export const basketFactoryAbi = parseAbi([
  'function basketCount() view returns (uint256)',
  'function basketAt(uint256 index) view returns (address)',
]);
