// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrBasketRegistry} from 'interfaces/IStarrBasketRegistry.sol';

/// @title IStarrBasketFactory
/// @notice Lets anyone create a basket token from oracle-registered legs and lists every basket it created
interface IStarrBasketFactory is IStarrBasketRegistry {
  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when a basket is created
  /// @param _basket The basket token
  /// @param _predecessor The basket it succeeds, zero for none
  /// @param _name The token name
  /// @param _symbol The token symbol
  /// @param _legs The leg tokens
  /// @param _units The units of each leg per 1e18 shares
  event BasketCreated(
    address indexed _basket,
    address indexed _predecessor,
    string _name,
    string _symbol,
    address[] _legs,
    uint256[] _units
  );

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when a leg is not registered in the oracle
  /// @param _leg The leg token
  error StarrBasketFactory_UnknownLeg(address _leg);

  /// @notice Thrown when the predecessor is neither zero nor a basket the factory created
  error StarrBasketFactory_UnknownPredecessor();

  /// @notice Thrown when the basket address does not sort below the quote token
  /// @param _basket The basket address the salt produced
  error StarrBasketFactory_BasketAboveQuote(address _basket);

  /// @notice Thrown when the factory is deployed over an oracle whose owner setters still work
  error StarrBasketFactory_OracleNotLocked();

  /*///////////////////////////////////////////////////////////////
                              LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Deploys a basket token with CREATE2 and registers it
  /// @dev Permissionless. The CREATE2 salt is `keccak256(abi.encode(msg.sender, _predecessor, _salt))`, so a
  ///      front-run with the same arguments lands at another address and cannot take this caller's basket or its
  ///      predecessor link. The basket must sort below the quote token so its pools hold it as currency0 and seat rent
  ///      is paid in the quote; mine the salt off-chain with `basketInitCodeHash`. The predecessor link is the
  ///      creator's claim, not a proof, and `creatorOf` names who made it
  /// @param _name The token name, at most 32 bytes
  /// @param _symbol The token symbol, at most 32 bytes
  /// @param _legs The leg tokens, each registered in the oracle, non-zero and distinct
  /// @param _units The units of each leg per 1e18 shares, non-zero
  /// @param _salt The CREATE2 salt
  /// @param _predecessor The basket this one succeeds, or zero
  /// @return _basket The basket token
  function createBasket(
    string calldata _name,
    string calldata _symbol,
    address[] calldata _legs,
    uint256[] calldata _units,
    bytes32 _salt,
    address _predecessor
  ) external returns (address _basket);

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the risk oracle every leg must be registered in
  /// @return _oracle The oracle
  function ORACLE() external view returns (IRiskSampler _oracle);

  /// @notice Returns the quote token every basket must sort below, USDG
  /// @return _quote The quote token
  function QUOTE() external view returns (address _quote);

  /// @notice Returns the basket a basket succeeds
  /// @param _basket The basket token
  /// @return _predecessor The predecessor, zero for none or for a token the factory did not create
  function predecessorOf(address _basket) external view returns (address _predecessor);

  /// @notice Returns the account that created a basket, whose claim its predecessor link is
  /// @param _basket The basket token
  /// @return _creator The creator, zero for a token the factory did not create
  function creatorOf(address _basket) external view returns (address _creator);

  /// @notice Returns the number of baskets created
  /// @return _count The count
  function basketCount() external view returns (uint256 _count);

  /// @notice Returns a basket by creation order
  /// @dev Reverts when the index is not below `basketCount`
  /// @param _index The position, from 0
  /// @return _basket The basket token
  function basketAt(uint256 _index) external view returns (address _basket);

  /// @notice Returns the init code hash of a basket, for predicting its CREATE2 address off-chain
  /// @dev The address is `computeCreate2Address(keccak256(abi.encode(creator, predecessor, salt)), hash, factory)`
  /// @param _name The token name
  /// @param _symbol The token symbol
  /// @param _legs The leg tokens
  /// @param _units The units of each leg per 1e18 shares
  /// @return _hash The keccak256 of the basket's creation code and constructor arguments
  function basketInitCodeHash(
    string calldata _name,
    string calldata _symbol,
    address[] calldata _legs,
    uint256[] calldata _units
  ) external pure returns (bytes32 _hash);
}
