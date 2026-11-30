// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice Stock token state read by the risk oracle
interface IStockToken {
  /// @notice Returns true when the token is paused
  function paused() external view returns (bool);

  /// @notice Returns true when the token's price oracle is paused
  function oraclePaused() external view returns (bool);

  /// @notice Returns the UI multiplier, in WAD
  function uiMultiplier() external view returns (uint256);
}
