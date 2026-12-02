// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice Tells which tokens are STARR baskets created by the factory
interface IStarrBasketRegistry {
  /// @notice Returns whether a token is a basket created by the factory
  /// @param _token The token
  /// @return _isBasket True if the factory created it
  function isBasket(address _token) external view returns (bool _isBasket);
}
