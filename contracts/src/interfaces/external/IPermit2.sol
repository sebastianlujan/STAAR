// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice Permit2's allowance setter
interface IPermit2 {
  /// @notice Lets `_spender` pull up to `_amount` of `_token` from the caller until `_expiration`
  /// @param _token The token
  /// @param _spender The spender
  /// @param _amount The allowance
  /// @param _expiration When the allowance expires, unix seconds
  function approve(address _token, address _spender, uint160 _amount, uint48 _expiration) external;
}
