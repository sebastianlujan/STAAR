// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IStarrAccess
/// @notice Owner access shared by the risk oracle's admin surfaces
interface IStarrAccess {
  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when the owner locks the admin surfaces for good
  event Locked();

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when the caller is not the owner
  error StarrRiskOracle_OnlyOwner();

  /// @notice Thrown when calling an owner setter, or `lock`, after the oracle is locked
  error StarrRiskOracle_Locked();

  /// @notice Thrown when a required address is zero
  error StarrRiskOracle_ZeroAddress();

  /*///////////////////////////////////////////////////////////////
                            LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Permanently disables every owner setter
  /// @dev Only the owner, one-way. The deploy script must call it before the pool is initialized
  function lock() external;

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the owner
  /// @return _owner The owner
  function OWNER() external view returns (address _owner);

  /// @notice Returns whether the owner setters are disabled
  /// @return _locked True after `lock`
  function locked() external view returns (bool _locked);
}
