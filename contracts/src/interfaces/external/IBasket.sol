// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice A basket of stock tokens
interface IBasket {
  /// @notice Returns the basket's tokens and the units held of each
  function legs() external view returns (address[] memory _tokens, uint256[] memory _units);
}
