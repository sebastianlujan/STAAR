// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IBasket} from 'interfaces/external/IBasket.sol';

/// @title IStarrBasketVault
/// @notice An ERC-20 basket backed in kind by fixed units of each leg token per share
interface IStarrBasketVault is IBasket {
  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when shares are minted against pulled legs
  /// @param _caller The account that paid the legs
  /// @param _receiver The account that received the shares
  /// @param _shares The shares minted
  /// @param _amounts The amount pulled of each leg, in leg order
  event Minted(address indexed _caller, address indexed _receiver, uint256 _shares, uint256[] _amounts);

  /// @notice Emitted when shares are burned for their legs
  /// @param _caller The account whose shares were burned
  /// @param _receiver The account the legs are due to
  /// @param _shares The shares burned
  /// @param _amounts The amount due of each leg, sent or owed, in leg order
  event Redeemed(address indexed _caller, address indexed _receiver, uint256 _shares, uint256[] _amounts);

  /// @notice Emitted when a redeemed leg cannot be sent and is owed instead
  /// @param _token The leg token
  /// @param _receiver The account it is owed to
  /// @param _amount The amount owed
  event LegOwed(address indexed _token, address indexed _receiver, uint256 _amount);

  /// @notice Emitted when an owed leg is paid
  /// @param _token The leg token
  /// @param _account The account it was owed to
  /// @param _to The recipient
  /// @param _amount The amount paid
  event Claimed(address indexed _token, address indexed _account, address indexed _to, uint256 _amount);

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when the legs are empty or mismatched, or a leg has a zero token, zero units or a repeated token
  error StarrBasketVault_InvalidLegs();

  /// @notice Thrown when minting or redeeming zero shares
  error StarrBasketVault_ZeroShares();

  /*///////////////////////////////////////////////////////////////
                              LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Mints `_shares` to `_receiver`, pulling each leg's units for them from the caller, rounded up
  /// @dev Reverts if any leg cannot be pulled, so no share is ever minted without full backing
  /// @param _shares The shares to mint
  /// @param _receiver The account that receives the shares
  /// @return _amounts The amount pulled of each leg, in leg order
  function mint(uint256 _shares, address _receiver) external returns (uint256[] memory _amounts);

  /// @notice Burns `_shares` from the caller and sends each leg's units for them to `_receiver`, rounded down
  /// @dev A leg that cannot be sent (paused, blocklisted) is owed to `_receiver`, so no leg blocks the others
  /// @param _shares The shares to burn
  /// @param _receiver The account the legs are due to
  /// @return _amounts The amount due of each leg, sent or owed, in leg order
  function redeem(uint256 _shares, address _receiver) external returns (uint256[] memory _amounts);

  /// @notice Sends `_to` everything the caller is owed of `_token`
  /// @dev Lets a receiver that cannot take the leg itself, such as a blocklisted account or a contract, redirect it
  /// @param _token The leg token
  /// @param _to The recipient
  /// @return _amount The amount paid, 0 when nothing is owed
  function claim(address _token, address _to) external returns (uint256 _amount);

  /// @notice Returns the amount of a leg owed to an account by redeems that could not send it
  /// @param _token The leg token
  /// @param _account The account
  /// @return _amount The amount owed
  function owed(address _token, address _account) external view returns (uint256 _amount);
}
