// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IFundamentalsRegistry} from 'interfaces/IFundamentalsRegistry.sol';
import {IRiskGrader} from 'interfaces/IRiskGrader.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';

/// @title IStarrRiskOracle
/// @notice Grades each basket with a risk notch and a frozen flag
interface IStarrRiskOracle is IRiskReader, IRiskSampler, IRiskGrader, IFundamentalsRegistry {
  /*///////////////////////////////////////////////////////////////
                            STRUCTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Constructor parameters, from `sim/out/params.json`
  /// @param lambda The EWMA decay factor, in WAD
  /// @param hysteresis How long a better notch stays pending before it applies, in seconds
  /// @param seedDays How far before the current day index the first sample starts, in calendar days
  /// @param ddSafe The distance to default at or above which a basket is safe, in WAD
  /// @param ddDistress The distance to default below which a basket is in distress, in WAD
  struct Params {
    uint256 lambda;
    uint40 hysteresis;
    uint40 seedDays;
    int256 ddSafe;
    int256 ddDistress;
  }

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the market factor feed, SPY
  /// @return _feed The feed
  function MARKET_FEED() external view returns (address _feed);

  /// @notice Returns the oracle parameters
  /// @return _params The parameters
  function params() external view returns (Params memory _params);
}
