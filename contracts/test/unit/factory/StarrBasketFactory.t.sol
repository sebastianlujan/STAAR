// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {TestERC20} from '@uniswap/v4-core/src/test/TestERC20.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IStarrBasketFactory} from 'interfaces/IStarrBasketFactory.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';

contract UnitStarrBasketFactory is Test {
  /// @notice USDG on Robinhood Chain, about 0.37 of the address space
  address internal constant _USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
  uint256 internal constant _UNITS_A = 3e18;
  uint256 internal constant _UNITS_B = 0.5e18;

  address internal _bob = makeAddr('bob');
  TestERC20 internal _legA = new TestERC20(type(uint128).max);
  TestERC20 internal _legB = new TestERC20(type(uint128).max);
  address[] internal _legs;
  uint256[] internal _units;
  StarrBasketFactory internal _factory;

  function setUp() public {
    StarrRiskOracle _oracle = new StarrRiskOracle(
      address(this), address(new MockAggregator(8)), IStarrRiskOracle.Params(0.97e18, 5 days, 150, 4e18, 1e18)
    );
    _oracle.setAsset(address(_legA), address(new MockAggregator(8)), false);
    _oracle.setAsset(address(_legB), address(new MockAggregator(8)), false);
    _factory = new StarrBasketFactory(_oracle, _USDG);
    _legs = [address(_legA), address(_legB)];
    _units = [_UNITS_A, _UNITS_B];
  }

  function test_WhenALegIsNotRegisteredInTheOracle() external {
    address _unknown = makeAddr('unknown');
    _legs[1] = _unknown;
    vm.expectRevert(abi.encodeWithSelector(IStarrBasketFactory.StarrBasketFactory_UnknownLeg.selector, _unknown));
    _factory.createBasket('Basket', 'BSKT', _legs, _units, 0, address(0));
  }

  function test_WhenThePredecessorIsNotABasket() external {
    vm.expectRevert(IStarrBasketFactory.StarrBasketFactory_UnknownPredecessor.selector);
    _factory.createBasket('Basket', 'BSKT', _legs, _units, 0, makeAddr('notBasket'));
  }

  function test_WhenTheSaltSortsTheBasketAboveTheQuote() external {
    (bytes32 _salt, address _predicted) = _mine('Basket', false);
    vm.expectRevert(
      abi.encodeWithSelector(IStarrBasketFactory.StarrBasketFactory_BasketAboveQuote.selector, _predicted)
    );
    _factory.createBasket('Basket', 'BSKT', _legs, _units, _salt, address(0));
  }

  function test_WhenABasketIsCreated() external {
    (bytes32 _salt, address _predicted) = _mine('Basket', true);
    vm.expectEmit(address(_factory));
    emit IStarrBasketFactory.BasketCreated(_predicted, address(0), 'Basket', 'BSKT', _legs, _units);
    address _basket = _factory.createBasket('Basket', 'BSKT', _legs, _units, _salt, address(0));

    assertEq(_basket, _predicted);
    assertTrue(_factory.isBasket(_basket));
    assertEq(_factory.basketCount(), 1);
    assertEq(_factory.basketAt(0), _basket);
    assertEq(_factory.predecessorOf(_basket), address(0));

    _legA.approve(_basket, type(uint256).max);
    _legB.approve(_basket, type(uint256).max);
    StarrBasketVault(_basket).mint(2e18, address(this));
    StarrBasketVault(_basket).redeem(2e18, _bob);
    assertEq(_legA.balanceOf(_bob), 2 * _UNITS_A);
    assertEq(_legB.balanceOf(_bob), 2 * _UNITS_B);

    // A front-runner's identical call lands on the same address, so the second creation fails
    vm.expectRevert();
    _factory.createBasket('Basket', 'BSKT', _legs, _units, _salt, address(0));
  }

  function test_WhenASecondBasketNamesTheFirstAsPredecessor() external {
    (bytes32 _salt, address _first) = _mine('Basket', true);
    _factory.createBasket('Basket', 'BSKT', _legs, _units, _salt, address(0));
    (_salt,) = _mine('Basket v2', true);
    address _second = _factory.createBasket('Basket v2', 'BSKT', _legs, _units, _salt, _first);

    assertEq(_factory.predecessorOf(_second), _first);
    assertEq(_factory.basketCount(), 2);
    assertEq(_factory.basketAt(0), _first);
    assertEq(_factory.basketAt(1), _second);
  }

  /// @notice Increments the salt from zero until the predicted basket sorts below the quote, or above it
  function _mine(string memory _name, bool _below) internal view returns (bytes32 _salt, address _basket) {
    bytes32 _hash = _factory.basketInitCodeHash(_name, 'BSKT', _legs, _units);
    for (uint256 _i;; ++_i) {
      _salt = bytes32(_i);
      _basket = vm.computeCreate2Address(_salt, _hash, address(_factory));
      if ((_basket < _USDG) == _below) return (_salt, _basket);
    }
  }
}
