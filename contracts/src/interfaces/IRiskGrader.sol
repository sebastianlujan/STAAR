// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IRiskGrader
/// @notice Grades baskets from their EWMA volatility and distance to default
interface IRiskGrader {
  /*///////////////////////////////////////////////////////////////
                            STRUCTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Stored risk of a basket, packed into one slot
  /// @param notchPlusOne The applied notch plus one; 0 means never poked
  /// @param frozen True when the basket is frozen
  /// @param pendingNotch The worst better notch seen since `pendingSince`
  /// @param pendingSince When the pending upgrade started
  /// @param pokedAt When the risk was last stored; `riskOf` reads frozen once it is older than the feed max age
  struct Risk {
    uint8 notchPlusOne;
    bool frozen;
    uint8 pendingNotch;
    uint40 pendingSince;
    uint40 pokedAt;
  }

  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when a basket's risk is recomputed
  /// @param _basket The basket
  /// @param _notch The applied notch, from 0 = A+ to 11 = D-
  /// @param _frozen True when the basket is frozen
  /// @param _sigma The annualized basket volatility in WAD
  event Poked(address indexed _basket, uint8 _notch, bool _frozen, uint256 _sigma);

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when a basket's legs are empty or their arrays differ in length
  error StarrRiskOracle_InvalidBasket();

  /// @notice Thrown when a basket leg is not a registered asset
  /// @param _token The leg
  error StarrRiskOracle_UnknownAsset(address _token);

  /// @notice Thrown when an `sri` class is out of range: MRM 1 to 7, CRM 1 to 6
  error StarrRiskOracle_InvalidClass();

  /*///////////////////////////////////////////////////////////////
                            LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Recomputes and stores a basket's risk
  /// @dev Freezes the basket instead of reverting when a leg is not registered
  /// @param _basket The basket
  function poke(address _basket) external;

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the issuer's PRIIPs credit risk measure, for display only
  /// @dev 4: the issuer is unrated (CQS 5), mapped down one step for a holding period of a year or less
  /// @return _crm The credit risk measure
  function ISSUER_CRM() external view returns (uint8 _crm);

  /// @notice Returns a basket's volatility and market beta
  /// @dev Reverts with `StarrRiskOracle_UnknownAsset` when a leg is not registered
  /// @param _basket The basket
  /// @return _sigma The annualized basket volatility in WAD
  /// @return _beta The value-weighted basket beta in WAD
  function basketSigma(address _basket) external view returns (uint256 _sigma, int256 _beta);

  /// @notice Returns the PRIIPs summary risk indicator from the pt 52 matrix, for display only
  /// @param _mrm The market risk measure, 1 to 7
  /// @param _crm The credit risk measure, 1 to 6
  /// @return _sri The summary risk indicator
  function sri(uint8 _mrm, uint8 _crm) external pure returns (uint8 _sri);
}
