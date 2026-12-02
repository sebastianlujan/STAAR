// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrBasketFactory} from 'interfaces/IStarrBasketFactory.sol';
import {IStarrBasketRegistry} from 'interfaces/IStarrBasketRegistry.sol';

/// @title StarrBasketFactory
/// @notice Creates basket tokens and keeps the registry that the hook and seat singletons read
/// @dev No owner, nothing upgradeable. Deploys only the basket ERC-20: pools, fees and seats live in singletons keyed
///      by the basket address
contract StarrBasketFactory is IStarrBasketFactory {
  /// @inheritdoc IStarrBasketFactory
  IRiskSampler public immutable ORACLE;
  /// @inheritdoc IStarrBasketFactory
  address public immutable QUOTE;

  /// @notice The baskets in creation order
  address[] internal _baskets;

  /// @inheritdoc IStarrBasketRegistry
  mapping(address _token => bool _isBasket) public isBasket;
  /// @inheritdoc IStarrBasketFactory
  mapping(address _basket => address _predecessor) public predecessorOf;
  /// @inheritdoc IStarrBasketFactory
  mapping(address _basket => address _creator) public creatorOf;

  /// @notice Sets the oracle and the quote token once
  /// @dev Reverts unless the oracle is locked, so no owner can repoint a leg's feed under live baskets
  /// @param _oracle The risk oracle every leg must be registered in
  /// @param _quote The quote token every basket must sort below, USDG
  constructor(IRiskSampler _oracle, address _quote) {
    if (!_oracle.locked()) revert StarrBasketFactory_OracleNotLocked();
    ORACLE = _oracle;
    QUOTE = _quote;
  }

  /// @inheritdoc IStarrBasketFactory
  function createBasket(
    string calldata _name,
    string calldata _symbol,
    address[] calldata _legs,
    uint256[] calldata _units,
    bytes32 _salt,
    address _predecessor
  ) external returns (address _basket) {
    for (uint256 _i; _i < _legs.length; ++_i) {
      if (ORACLE.feedOf(_legs[_i]) == address(0)) revert StarrBasketFactory_UnknownLeg(_legs[_i]);
    }
    if (_predecessor != address(0) && !isBasket[_predecessor]) revert StarrBasketFactory_UnknownPredecessor();
    // Binding the caller and the predecessor gives a front-runner a different address, never this caller's basket
    bytes32 _boundSalt = keccak256(abi.encode(msg.sender, _predecessor, _salt));
    _basket = address(new StarrBasketVault{salt: _boundSalt}(_name, _symbol, _legs, _units));
    if (_basket >= QUOTE) revert StarrBasketFactory_BasketAboveQuote(_basket);
    isBasket[_basket] = true;
    predecessorOf[_basket] = _predecessor;
    creatorOf[_basket] = msg.sender;
    _baskets.push(_basket);
    emit BasketCreated(_basket, _predecessor, _name, _symbol, _legs, _units);
  }

  /// @inheritdoc IStarrBasketFactory
  function basketCount() external view returns (uint256 _count) {
    _count = _baskets.length;
  }

  /// @inheritdoc IStarrBasketFactory
  function basketAt(uint256 _index) external view returns (address _basket) {
    _basket = _baskets[_index];
  }

  /// @inheritdoc IStarrBasketFactory
  function basketInitCodeHash(
    string calldata _name,
    string calldata _symbol,
    address[] calldata _legs,
    uint256[] calldata _units
  ) external pure returns (bytes32 _hash) {
    _hash = keccak256(abi.encodePacked(type(StarrBasketVault).creationCode, abi.encode(_name, _symbol, _legs, _units)));
  }
}
