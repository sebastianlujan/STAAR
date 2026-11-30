// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IStarrAccess} from 'interfaces/IStarrAccess.sol';

/// @title IFundamentalsRegistry
/// @notice Stores reported fundamentals and derives each token's naive Merton distance to default
interface IFundamentalsRegistry is IStarrAccess {
  /*///////////////////////////////////////////////////////////////
                            STRUCTS
  //////////////////////////////////////////////////////////////*/
  /// @notice A token's reported fundamentals
  /// @param shares The shares outstanding, as a whole share count
  /// @param debtUsd Short-term debt plus half of long-term debt, in WAD USD
  /// @param periodEnd The end of the reported period, which the report age is measured from
  /// @param sourceHash The hash of the source filing
  struct Fundamentals {
    uint128 shares;
    uint128 debtUsd;
    uint40 periodEnd;
    bytes32 sourceHash;
  }

  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when the reporter is set
  /// @param _reporter The new reporter
  event ReporterSet(address indexed _reporter);

  /// @notice Emitted when a token's fundamentals are reported
  /// @param _token The stock token
  /// @param _shares The shares outstanding, as a whole share count
  /// @param _debtUsd Short-term debt plus half of long-term debt, in WAD USD
  /// @param _periodEnd The end of the reported period
  /// @param _sourceHash The hash of the source filing
  event Reported(address indexed _token, uint128 _shares, uint128 _debtUsd, uint40 _periodEnd, bytes32 _sourceHash);

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when the caller is not the reporter
  error StarrRiskOracle_OnlyReporter();

  /// @notice Thrown unless `shares > 0` and `0 < periodEnd <= now`
  error StarrRiskOracle_InvalidReport();

  /*///////////////////////////////////////////////////////////////
                            LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Sets the reporter
  /// @dev Only the owner
  /// @param _reporter The new reporter
  function setReporter(address _reporter) external;

  /// @notice Stores a token's fundamentals
  /// @dev Only the reporter. Valid only when `_shares > 0` and `0 < _periodEnd <= now`
  /// @param _token The stock token
  /// @param _shares The shares outstanding, as a whole share count
  /// @param _debtUsd Short-term debt plus half of long-term debt, in WAD USD
  /// @param _periodEnd The end of the reported period
  /// @param _sourceHash The hash of the source filing
  function report(address _token, uint128 _shares, uint128 _debtUsd, uint40 _periodEnd, bytes32 _sourceHash) external;

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns a token's last reported fundamentals
  /// @param _token The stock token
  /// @return _fundamentals The fundamentals
  function fundamentals(address _token) external view returns (Fundamentals memory _fundamentals);

  /// @notice Returns a token's distance to default
  /// @param _token The stock token
  /// @return _dd The distance to default in WAD
  /// @return _covered True when the token is not exempt and its `periodEnd` is no older than 135 days
  function distanceToDefault(address _token) external view returns (int256 _dd, bool _covered);
}
