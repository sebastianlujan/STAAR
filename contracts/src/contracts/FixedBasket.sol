// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IBasket} from 'interfaces/external/IBasket.sol';

/// @title FixedBasket
/// @notice A demo basket whose legs are set once at deployment
contract FixedBasket is IBasket {
  /// @notice The basket's tokens
  address[] internal _tokens;
  /// @notice The units held of each token
  uint256[] internal _units;

  /// @notice Sets the legs; the oracle rejects empty or mismatched arrays when grading
  /// @param _legTokens The basket's tokens
  /// @param _legUnits The units held of each token
  constructor(address[] memory _legTokens, uint256[] memory _legUnits) {
    _tokens = _legTokens;
    _units = _legUnits;
  }

  /// @inheritdoc IBasket
  function legs() external view returns (address[] memory _legTokens, uint256[] memory _legUnits) {
    return (_tokens, _units);
  }
}
