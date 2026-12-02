// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IStockToken} from 'interfaces/external/IStockToken.sol';

/// @title IFaucetToken
/// @notice A testnet stand-in for USDG or a stock token: an ERC-20 anyone can mint, a capped amount per call
interface IFaucetToken is IStockToken {
  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when one mint asks for more than the cap
  /// @param _amount The requested amount
  /// @param _cap The most one call can mint
  error FaucetToken_AboveCap(uint256 _amount, uint256 _cap);

  /*///////////////////////////////////////////////////////////////
                            LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Mints tokens to anyone, up to the cap per call
  /// @param _to The recipient
  /// @param _amount The amount, in token units
  function mint(address _to, uint256 _amount) external;

  /// @notice The most one `mint` call can mint
  /// @return _cap The cap, in token units
  function MINT_CAP() external view returns (uint256 _cap);
}
