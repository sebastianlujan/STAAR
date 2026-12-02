// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {IBasket} from 'interfaces/external/IBasket.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';

/// @title NavLib
/// @notice A basket's net asset value from its legs' Chainlink feeds, and the v4 pool price a price implies
library NavLib {
  /// @notice Returns the USD value of one basket share: the sum of each leg's units times its feed's latest answer
  /// @dev shortcut: assumes 18-decimal legs, like every stock token on Robinhood Chain; scale each leg by its decimals
  ///      if another kind of leg is ever listed. Reverts on a negative answer or a leg without a feed
  /// @param _basket The basket
  /// @param _sampler The oracle holding each leg's feed
  /// @return _nav The value in USD, WAD
  function nav(address _basket, IRiskSampler _sampler) internal view returns (uint256 _nav) {
    (address[] memory _tokens, uint256[] memory _units) = IBasket(_basket).legs();
    for (uint256 _i; _i < _tokens.length; ++_i) {
      IAggregatorV3 _feed = IAggregatorV3(_sampler.feedOf(_tokens[_i]));
      (, int256 _answer,,,) = _feed.latestRoundData();
      _nav += FixedPointMathLib.mulDiv(_units[_i], SafeCastLib.toUint256(_answer), 10 ** _feed.decimals());
    }
  }

  /// @notice Converts a price to a v4 sqrt price: `sqrt(price * 10^decimals1 / 10^(priceDecimals + decimals0)) * 2^96`
  /// @dev The 2^192 scaling stays inside a 512-bit mulDiv
  /// @param _price The price of one whole currency0 in whole currency1
  /// @param _priceDecimals The price's decimals
  /// @param _decimals0 The decimals of currency0
  /// @param _decimals1 The decimals of currency1
  /// @return _sqrtPriceX96 The sqrt price, Q64.96
  function sqrtPriceX96(
    uint256 _price,
    uint8 _priceDecimals,
    uint8 _decimals0,
    uint8 _decimals1
  ) internal pure returns (uint160 _sqrtPriceX96) {
    uint256 _ratioX192 = FixedPointMathLib.fullMulDiv(
      _price * 10 ** _decimals1, 1 << 192, 10 ** (uint256(_priceDecimals) + _decimals0)
    );
    _sqrtPriceX96 = SafeCastLib.toUint160(FixedPointMathLib.sqrt(_ratioX192));
  }
}
