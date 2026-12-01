// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';

/// @notice Simulates a one-factor world with a known beta: `r_asset = beta * r_market + idiosyncratic`
library FactorPathSim {
  /// @notice Draws a deterministic approximate standard normal in WAD, the Irwin-Hall sum of 12 uniforms minus 6
  /// @param _seed The path seed
  /// @param _index The draw index
  /// @return _z The draw
  function normal(bytes32 _seed, uint256 _index) internal pure returns (int256 _z) {
    for (uint256 _k; _k < 12; ++_k) {
      _z += int256(uint256(keccak256(abi.encode(_seed, _index, _k))) % 1e18);
    }
    return _z - 6e18;
  }

  /// @notice Draws daily log returns for the market and for one asset with a known beta
  /// @param _seed The path seed
  /// @param _days The number of returns
  /// @param _beta The asset's true market beta in WAD
  /// @param _sigmaM The market's daily volatility in WAD
  /// @param _sigmaE The asset's daily idiosyncratic volatility in WAD
  /// @return _market The market returns in WAD
  /// @return _asset The asset returns in WAD
  function returnsOf(
    bytes32 _seed,
    uint256 _days,
    int256 _beta,
    int256 _sigmaM,
    int256 _sigmaE
  ) internal pure returns (int256[] memory _market, int256[] memory _asset) {
    _market = new int256[](_days);
    _asset = new int256[](_days);
    for (uint256 _t; _t < _days; ++_t) {
      _market[_t] = FixedPointMathLib.sMulWad(_sigmaM, normal(_seed, 2 * _t));
      _asset[_t] =
        FixedPointMathLib.sMulWad(_beta, _market[_t]) + FixedPointMathLib.sMulWad(_sigmaE, normal(_seed, 2 * _t + 1));
    }
  }

  /// @notice Compounds log returns into a price path
  /// @param _start The first price, in any unit
  /// @param _returns The log returns in WAD
  /// @return _path The prices, one more than the returns
  function pricesOf(int256 _start, int256[] memory _returns) internal pure returns (int256[] memory _path) {
    _path = new int256[](_returns.length + 1);
    _path[0] = _start;
    for (uint256 _t; _t < _returns.length; ++_t) {
      _path[_t + 1] = _path[_t] * FixedPointMathLib.expWad(_returns[_t]) / 1e18;
    }
  }
}
