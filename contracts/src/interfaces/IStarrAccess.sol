// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IStarrAccess
/// @notice Owner access shared by the risk oracle's admin surfaces
interface IStarrAccess {
  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when the caller is not the owner
  error StarrRiskOracle_OnlyOwner();

  /// @notice Thrown when a required address is zero
  error StarrRiskOracle_ZeroAddress();

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the owner
  /// @return _owner The owner
  function OWNER() external view returns (address _owner);
}
