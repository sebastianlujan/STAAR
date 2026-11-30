// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice Chainlink AggregatorV3 price feed
interface IAggregatorV3 {
  /// @notice Returns the number of decimals of the answer
  function decimals() external view returns (uint8);

  /// @notice Returns the latest round
  function latestRoundData()
    external
    view
    returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);

  /// @notice Returns the round with the given id
  function getRoundData(uint80 _roundId)
    external
    view
    returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}
