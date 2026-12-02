// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IRiskReader
/// @notice Basket risk reads for the hook and the seat auction
interface IRiskReader {
  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns a basket's risk grade
  /// @dev A basket that has never been poked returns (11, true); a grade not poked within the feed max age reads frozen
  /// @param _basket The basket
  /// @return _notch The risk notch, from 0 = A+ to 11 = D-
  /// @return _frozen True when the grade must not be used
  function riskOf(address _basket) external view returns (uint8 _notch, bool _frozen);

  /// @notice Returns a basket's volatility and market beta
  /// @dev Reverts with `StarrRiskOracle_UnknownAsset` when a leg is not registered
  /// @param _basket The basket
  /// @return _sigma The annualized basket volatility in WAD
  /// @return _beta The value-weighted basket beta in WAD
  function basketSigma(address _basket) external view returns (uint256 _sigma, int256 _beta);
}
