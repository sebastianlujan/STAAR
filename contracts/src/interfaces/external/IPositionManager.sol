// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice The PositionManager calls the seed and smoke runs make
interface IPositionManager {
  /// @notice Runs the encoded actions in one unlock
  /// @param _unlockData `abi.encode(bytes actions, bytes[] params)`
  /// @param _deadline The latest timestamp the call may run at
  function modifyLiquidities(bytes calldata _unlockData, uint256 _deadline) external payable;

  /// @notice The id the next minted position gets
  /// @return _tokenId The id
  function nextTokenId() external view returns (uint256 _tokenId);

  /// @notice The owner of a position
  /// @param _tokenId The position
  /// @return _owner The owner
  function ownerOf(uint256 _tokenId) external view returns (address _owner);

  /// @notice The liquidity of a position
  /// @param _tokenId The position
  /// @return _liquidity The liquidity
  function getPositionLiquidity(uint256 _tokenId) external view returns (uint128 _liquidity);
}
