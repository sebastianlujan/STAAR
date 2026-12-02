// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20Minimal} from '@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {StarrHarness} from 'test/utils/StarrHarness.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

/// @notice The hook accrues rent before every swap and liquidity change, against a real PoolManager. While seated
///         the LP fee is zero, so a position's quote fee growth is rent only
contract UnitStarrHookAccrual is StarrHarness {
  /// @notice 1e12 quote a second over the 1-day term
  uint256 internal constant _RENT = 86_400e12;
  uint256 internal constant _HOUR_RENT = 3600e12;

  address internal _basket;
  MockRiskReader internal _reader = new MockRiskReader();
  StarrHook internal _hook;
  IStarrSeatAuction internal _seat;
  PoolKey internal _poolKey;

  function setUp() public {
    deployHarness();
    _deployQuote();
    StarrBasketFactory _factory = new StarrBasketFactory(IRiskSampler(address(_reader)), _QUOTE);
    _basket = _createBasket(_factory, _reader);
    _hook = _deployHook(address(_factory), _reader, _RENT);
    _seat = _hook.SEATS();
    _poolKey = _hook.poolKeyOf(_basket);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
    _reader.setRisk(_basket, 5, false);
    IERC20Minimal(_QUOTE).approve(address(_seat), type(uint256).max);
  }

  function test_WhenAJustInTimePositionWrapsASwapOrADripOrAnotherAdd() external {
    _modify(-60, 60, 1e18, 0);
    _takeSeat();
    uint256 _escrow = _escrowOf();
    for (uint256 _action; _action < 3; ++_action) {
      skip(1 hours);
      // 99 times the resting liquidity, in one block around the action; adding it first pays the hour out
      _modify(-60, 60, 99e18, 1);
      assertEq(_escrow - _escrowOf(), (_action + 1) * _HOUR_RENT, 'the hour not paid out before the add');
      uint256 _growth = _growthLast(-60, 60, 1);
      if (_action == 0) _swap(true, 1e15);
      else if (_action == 1) _seat.drip(_basket);
      else _modify(-120, 120, 1e18, 2);
      _modify(-60, 60, -99e18, 1);
      assertEq(_growthLast(-60, 60, 1), _growth, 'the just in time position earned rent');
    }
    _modify(-60, 60, -1e18, 0);
    assertApproxEqAbs(_rentOf(-60, 60, 1e18, 0, 0), 3 * _HOUR_RENT, 3, 'rent of the resting position');
  }

  function test_WhenTheSeatHolderSwapsThePriceIntoItsOwnRangeAndDrips() external {
    _modify(-60, 60, 1e18, 0);
    // The seat holder's dust, in a range nobody else holds
    _modify(600, 660, 1e9, 1);
    _takeSeat();
    skip(1 hours);
    uint256 _escrow = _escrowOf();

    // In one block its fee-free swaps move the price into its range and back around a drip
    _swapTo(630);
    _seat.drip(_basket);
    _swapTo(0);
    assertEq(_escrow - _escrowOf(), _HOUR_RENT, 'paid out other than the hour before the swap');
    _modify(600, 660, -1e9, 1);
    assertEq(_growthLast(600, 660, 1), 0, 'the holder redirected rent');
    _modify(-60, 60, -1e18, 0);
    assertApproxEqAbs(_rentOf(-60, 60, 1e18, 0, 0), _HOUR_RENT, 1, 'rent of the resting position');
  }

  function test_WhenTwoLPsProvideEqualLiquidityOverDifferentSpans() external {
    // A deep resting position keeps the liquidity in range nearly constant
    _modify(-60, 60, 1000e18, 0);
    // A stays the 18 hours, B the middle 6
    _modify(-60, 60, 1e18, 1);
    _takeSeat();
    skip(6 hours);
    _modify(-60, 60, 1e18, 2);
    uint256 _growthB = _growthLast(-60, 60, 2);
    skip(6 hours);
    _modify(-60, 60, -1e18, 2);
    skip(6 hours);
    _modify(-60, 60, -1e18, 1);

    uint256 _rentA = _rentOf(-60, 60, 1e18, 1, 0);
    uint256 _rentB = _rentOf(-60, 60, 1e18, 2, _growthB);
    assertApproxEqRel(_rentB, 6 * _HOUR_RENT / 1002, 0.0001e18, 'B: 1/1002 of six hours');
    assertApproxEqRel(_rentA, 3 * _rentB, 0.001e18, 'A: three times the liquidity-time of B');
  }

  function test_WhenNoLiquidityIsInRange() external {
    _modify(600, 660, 1e18, 0);
    _takeSeat();
    skip(12 hours);
    uint256 _escrow = _escrowOf();

    // Nobody was in range, so the first in-range position finds the half term of rent in the carry
    _modify(-60, 60, 1e18, 1);
    uint256 _growth = _growthLast(-60, 60, 1);
    _swap(true, 1e15);
    _seat.drip(_basket);
    _modify(-60, 60, -1e18, 1);
    _modify(600, 660, -1e18, 0);
    assertEq(_growthLast(-60, 60, 1), _growth, 'liquidity added next earned the rent at once');
    assertEq(_escrowOf(), _escrow, 'rent moved');
  }

  function test_WhenTheQuoteTokenRejectsTheRentTransfer() external {
    _modify(-60, 60, 1e18, 0);
    _takeSeat();
    skip(1 hours);
    uint256 _escrow = _escrowOf();

    // A paused or blocklisting quote: the seat's transfer to the PoolManager reverts
    vm.mockCallRevert(_QUOTE, abi.encodeWithSelector(IERC20Minimal.transfer.selector, address(manager)), 'paused');
    _swap(true, 1e15);
    _modify(-60, 60, 1e18, 1);
    _modify(-60, 60, -1e18, 1);
    _modify(-60, 60, -0.5e18, 0);
    assertEq(_escrowOf(), _escrow, 'rent moved');

    vm.clearMockedCalls();
    _swap(true, 1e15);
    assertEq(_escrow - _escrowOf(), _HOUR_RENT, 'the rent due not paid out');
  }

  function test_WhenTheSeatsAccrualReverts() external {
    _modify(-60, 60, 1e18, 0);
    _takeSeat();
    skip(1 hours);

    vm.mockCallRevert(address(_seat), abi.encodeWithSelector(IStarrSeatAuction.accrue.selector), 'any');
    _modify(-60, 60, -0.5e18, 0);
    _modify(-60, 60, 1e18, 1);
    _swap(true, 1e15);
    _modify(-60, 60, -0.5e18, 0);
    (uint128 _left,,) =
      StateLibrary.getPositionInfo(manager, _poolKey.toId(), address(modifyLiquidityRouter), -60, 60, bytes32(0));
    assertEq(_left, 0, 'exit incomplete');
  }

  /// @dev This contract wins the seat at the rent
  function _takeSeat() internal {
    _seat.bid(_basket, _RENT);
    skip(_AUCTION);
    _seat.settle(_basket);
  }

  function _modify(int24 _lower, int24 _upper, int256 _delta, uint256 _salt) internal {
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(_lower, _upper, _delta, bytes32(_salt)), '');
  }

  function _swap(bool _zeroForOne, uint256 _amountIn) internal {
    uint160 _limit = _zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1;
    swapRouter.swap(
      _poolKey, SwapParams(_zeroForOne, -int256(_amountIn), _limit), PoolSwapTest.TestSettings(false, false), ''
    );
  }

  /// @dev Swaps exactly to the price at `_tick`
  function _swapTo(int24 _tick) internal {
    (, int24 _current,,) = StateLibrary.getSlot0(manager, _poolKey.toId());
    swapRouter.swap(
      _poolKey,
      SwapParams(_tick < _current, -1e30, TickMath.getSqrtPriceAtTick(_tick)),
      PoolSwapTest.TestSettings(false, false),
      ''
    );
  }

  /// @dev A position's quote fee growth inside as of its last change
  function _growthLast(int24 _lower, int24 _upper, uint256 _salt) internal view returns (uint256 _growth) {
    (,, _growth) = StateLibrary.getPositionInfo(
      manager, _poolKey.toId(), address(modifyLiquidityRouter), _lower, _upper, bytes32(_salt)
    );
  }

  /// @dev The rent a position collected since its fee growth read `_growthAtAdd`
  function _rentOf(
    int24 _lower,
    int24 _upper,
    uint256 _liquidity,
    uint256 _salt,
    uint256 _growthAtAdd
  ) internal view returns (uint256) {
    return (_growthLast(_lower, _upper, _salt) - _growthAtAdd) * _liquidity >> 128;
  }

  function _escrowOf() internal view returns (uint256) {
    return IERC20Minimal(_QUOTE).balanceOf(address(_seat));
  }
}
