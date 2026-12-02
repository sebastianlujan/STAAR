// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Vm} from 'forge-std/Vm.sol';

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {IERC20Minimal} from '@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol';
import {CustomRevert} from '@uniswap/v4-core/src/libraries/CustomRevert.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {BalanceDelta, toBalanceDelta} from '@uniswap/v4-core/src/types/BalanceDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {IBasket} from 'interfaces/external/IBasket.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {HysteresisOracle} from 'test/unit/oracle/Hysteresis.t.sol';
import {StarrHarness} from 'test/utils/StarrHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrHookPoolManager is StarrHarness {
  uint8 internal constant _NOTCH = 5;
  uint256 internal constant _AMOUNT_IN = 1e14;
  uint256 internal constant _RENT = 100;

  address internal _basket;
  address internal _manager = makeAddr('manager');
  MockRiskReader internal _reader = new MockRiskReader();
  StarrBasketFactory internal _factory;
  StarrHook internal _hook;
  IStarrSeatAuction internal _seat;
  PoolKey internal _poolKey;

  function setUp() public {
    deployHarness();
    // The basket's pool is (basket, quote), so the tests trade currency0 for currency1 as before
    currency1 = _deployQuote();
    _factory = new StarrBasketFactory(IRiskSampler(address(_reader)), _QUOTE);
    _basket = _createBasket(_factory, _reader);
    currency0 = Currency.wrap(_basket);
    _bindHook(_reader);
  }

  function test_Initialize_WhenTheFeeIsDynamic() external {
    assertEq(manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0)), 0);
  }

  function test_Initialize_WhenTheFeeIsStatic() external {
    _poolKey.fee = 3000;
    _expectWrapped(IHooks.beforeInitialize.selector, IStarrHook.StarrHook_InvalidPoolKey.selector);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
  }

  function test_Initialize_WhenTheKeyIsForeign() external {
    _poolKey.tickSpacing = 10;
    _expectWrapped(IHooks.beforeInitialize.selector, IStarrHook.StarrHook_InvalidPoolKey.selector);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));

    _poolKey.tickSpacing = _SPACING;
    _poolKey.currency1 = Currency.wrap(address(uint160(Currency.unwrap(currency1)) - 1));
    _expectWrapped(IHooks.beforeInitialize.selector, IStarrHook.StarrHook_InvalidPoolKey.selector);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));

    // A token the factory did not create
    _poolKey = _hook.poolKeyOf(makeAddr('token'));
    _expectWrapped(IHooks.beforeInitialize.selector, IStarrHook.StarrHook_InvalidPoolKey.selector);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
  }

  function test_Initialize_WhenThePriceIsOffTheNAV() external {
    // 1.0001^100 is 1.01005: just over 1% above the basket's NAV of one quote
    _expectWrapped(IHooks.beforeInitialize.selector, IStarrHook.StarrHook_InvalidPrice.selector);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(100));
    assertEq(manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(99)), 99);
  }

  function test_Swap_WhenTheBasketIsNotFrozen() external {
    _initWithLiquidity();
    _reader.setRisk(_basket, _NOTCH, false);

    _swap();

    // the pool's base fee is 0, so any growth comes from the override
    (uint256 _growth0,) = StateLibrary.getFeeGrowthGlobals(manager, _poolKey.toId());
    uint256 _feePaid = (_growth0 * StateLibrary.getLiquidity(manager, _poolKey.toId())) >> 128;
    assertApproxEqAbs(_feePaid, (_AMOUNT_IN * _hook.feeByNotch(_NOTCH)) / 1e6, 2);
    assertGt(_feePaid, 0);
  }

  function test_Swap_WhenTheBasketIsFrozen() external {
    _initWithLiquidity();
    _reader.setRisk(_basket, _NOTCH, true);

    _expectWrapped(IHooks.beforeSwap.selector, IStarrHook.StarrHook_Frozen.selector);
    _swap();

    _reader.setRisk(_basket, _NOTCH, false);
    _swap();
  }

  function test_Swap_WhenTheGradeIsStale() external {
    _bindGradedOracle();
    skip(25 hours);
    _swap();
    // No poke since: the grade is now older than the max age
    skip(1);
    _expectWrapped(IHooks.beforeSwap.selector, IStarrHook.StarrHook_Frozen.selector);
    _swap();
  }

  function test_Drip_WhenTheGradeIsStale() external {
    HysteresisOracle _oracle = _bindGradedOracle();
    _seatManager();
    // Past the max age the grade reads frozen; the drip still pokes it and moves the rent
    skip(25 hours + 1);
    (, bool _frozen) = _oracle.riskOf(_basket);
    assertTrue(_frozen, 'grade not stale');
    uint256 _escrow = currency1.balanceOf(address(_seat));
    _seat.drip(_basket);
    assertEq(_oracle.risk(_basket).pokedAt, block.timestamp, 'grade not poked');
    assertLt(currency1.balanceOf(address(_seat)), _escrow, 'rent did not move');
  }

  function test_RemoveLiquidity_WhenTheBasketIsFrozen() external {
    _initWithLiquidity();
    _reader.setRisk(_basket, _NOTCH, true);
    uint256 _before0 = currency0.balanceOf(address(this));
    uint256 _before1 = currency1.balanceOf(address(this));

    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-60, 60, -1e18, 0), '');

    assertGt(currency0.balanceOf(address(this)), _before0);
    assertGt(currency1.balanceOf(address(this)), _before1);
    assertEq(StateLibrary.getLiquidity(manager, _poolKey.toId()), 0);
  }

  function test_Swap_WhenNoManagerIsSeated() external {
    _initWithLiquidity();
    _reader.setRisk(_basket, _NOTCH, false);

    assertEq(_swapAndCheck(true, true, _AMOUNT_IN), 0, 'no hook fee');
    assertEq(_swapAndCheck(false, false, _AMOUNT_IN), 0, 'no hook fee');
  }

  function test_Swap_WhenAManagerIsSeated() external {
    _initWithLiquidity();
    _seatManager();

    // the grade fee on the output, the whole input since the LP fee is zero
    assertApproxEqRel(_swapAndCheck(true, true, _AMOUNT_IN), _AMOUNT_IN * _hook.feeByNotch(_NOTCH) / 1e6, 0.001e18);
    _swapAndCheck(true, false, _AMOUNT_IN);
    _swapAndCheck(false, true, _AMOUNT_IN);
    _swapAndCheck(false, false, _AMOUNT_IN);
    (uint256 _growth0, uint256 _growth1) = StateLibrary.getFeeGrowthGlobals(manager, _poolKey.toId());
    assertEq(_growth0 + _growth1, 0, 'LPs earned a fee while seated');
  }

  function test_Swap_WhenTwoBasketsRunSideBySide() external {
    _initWithLiquidity();
    address _other = _createBasket(_factory, _reader);
    PoolKey memory _otherKey = _hook.poolKeyOf(_other);
    manager.initialize(_otherKey, TickMath.getSqrtPriceAtTick(0));
    modifyLiquidityRouter.modifyLiquidity(_otherKey, ModifyLiquidityParams(-60, 60, 1e18, 0), '');
    _reader.setRisk(_other, 8, false);
    _seatManager();
    uint256 _claims = _claimsOf(_manager);

    // The other basket is unseated: its LPs earn its own grade fee and nobody earns claims
    swapRouter.swap(
      _otherKey,
      SwapParams(true, -int256(_AMOUNT_IN), TickMath.MIN_SQRT_PRICE + 1),
      PoolSwapTest.TestSettings(false, false),
      ''
    );
    (uint256 _growth0,) = StateLibrary.getFeeGrowthGlobals(manager, _otherKey.toId());
    uint256 _lpFee = (_growth0 * StateLibrary.getLiquidity(manager, _otherKey.toId())) >> 128;
    assertApproxEqAbs(_lpFee, _AMOUNT_IN * _hook.feeByNotch(8) / 1e6, 2, 'LP fee of the other basket');
    assertEq(_seat.manager(_other), address(0), 'manager of the other basket');
    assertEq(_claimsOf(_manager), _claims, 'claims from the other basket');

    // The seated basket still pays its manager at its own grade
    assertGt(_swapAndCheck(true, true, _AMOUNT_IN), 0);
  }

  function test_Swap_WhenTheManagerCodeReverts() external {
    _initWithLiquidity();
    _seatManager();
    vm.etch(_manager, hex'fe');

    assertGt(_swapAndCheck(false, true, _AMOUNT_IN), 0);
  }

  /// forge-config: default.fuzz.runs = 10000
  function test_Swap_WhenFuzzed(bool _zeroForOne, bool _exactIn, uint256 _amount, uint8 _notch, bool _seated) external {
    _initWithLiquidity();
    _amount = bound(_amount, 1, 1e15);
    if (_seated) _seatManager();
    _reader.setRisk(_basket, _notch, false);

    _swapAndCheck(_zeroForOne, _exactIn, _amount);
  }

  function test_ClaimFees_WhenTheManagerClaimsItsFees() external {
    _initWithLiquidity();
    _seatManager();
    uint256 _fee = _swapAndCheck(true, true, _AMOUNT_IN);

    vm.startPrank(_manager);
    manager.setOperator(address(_seat), true);
    _seat.claimFees(currency1, _fee);
    vm.stopPrank();
    assertEq(currency1.balanceOf(_manager), _fee);
    assertEq(manager.balanceOf(_manager, currency1.toId()), 0);
  }

  /// @dev Deploys the hook over `_riskReader` and rebuilds the basket's pool key
  function _bindHook(IRiskReader _riskReader) internal {
    _hook = _deployHook(address(_factory), _riskReader, _RENT);
    _seat = _hook.SEATS();
    _poolKey = _hook.poolKeyOf(_basket);
  }

  /// @dev Swaps and checks the fees against the pool's own delta and LP fee, read from the Swap event: seated, LP fee 0
  ///      and the grade fee as the manager's claims; unseated, the grade fee as the LP fee and no claims
  function _swapAndCheck(bool _zeroForOne, bool _exactIn, uint256 _amount) internal returns (uint256 _fee) {
    bool _unspecified1 = _exactIn == _zeroForOne;
    uint256 _feeId = (_unspecified1 ? currency1 : currency0).toId();
    uint256 _claimsBefore = manager.balanceOf(_manager, _feeId);
    uint256 _totalBefore = _claimsOf(_manager);
    (BalanceDelta _paid, BalanceDelta _raw, uint24 _lpFee) = _poolSwap(_zeroForOne, _exactIn, _amount);

    (uint8 _notch,) = _reader.riskOf(_basket);
    bool _seated = _seat.manager(_basket) != address(0);
    int256 _rawUnspecified = _unspecified1 ? _raw.amount1() : _raw.amount0();
    _fee = _seated ? FixedPointMathLib.abs(_rawUnspecified) * _hook.feeByNotch(_notch) / 1e6 : 0;
    assertEq(_lpFee, _seated ? 0 : _hook.feeByNotch(_notch), 'LP fee');
    assertEq(manager.balanceOf(_manager, _feeId) - _claimsBefore, _fee, 'fee on the unspecified currency');
    assertEq(_claimsOf(_manager) - _totalBefore, _fee, 'fee on the specified currency');
    assertEq(_claimsOf(address(_seat)) + _claimsOf(address(_hook)), 0, 'seat or hook holds claims');
    assertEq(_unspecified1 ? _paid.amount1() : _paid.amount0(), _rawUnspecified - int256(_fee), 'swapper pays the fee');
    assertEq(
      _unspecified1 ? _paid.amount0() : _paid.amount1(),
      _exactIn ? -int256(_amount) : int256(_amount),
      'specified amount not exact'
    );
    assertEq(currency0.balanceOf(address(_hook)) + currency1.balanceOf(address(_hook)), 0, 'hook holds tokens');
  }

  /// @dev Swaps; returns what the swapper paid, and the swap's delta before the hook delta and its LP fee, from the
  ///      PoolManager's Swap event
  function _poolSwap(
    bool _zeroForOne,
    bool _exactIn,
    uint256 _amount
  ) internal returns (BalanceDelta, BalanceDelta, uint24) {
    vm.recordLogs();
    BalanceDelta _paid = swapRouter.swap(
      _poolKey,
      SwapParams(
        _zeroForOne,
        _exactIn ? -int256(_amount) : int256(_amount),
        _zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
      ),
      PoolSwapTest.TestSettings(false, false),
      ''
    );
    Vm.Log[] memory _logs = vm.getRecordedLogs();
    for (uint256 _i; _i < _logs.length; ++_i) {
      if (_logs[_i].emitter == address(manager) && _logs[_i].topics[0] == IPoolManager.Swap.selector) {
        (int128 _amount0, int128 _amount1,,,, uint24 _fee) =
          abi.decode(_logs[_i].data, (int128, int128, uint160, uint128, int24, uint24));
        return (_paid, toBalanceDelta(_amount0, _amount1), _fee);
      }
    }
    revert('no Swap event');
  }

  /// @dev An account's claims on both currencies
  function _claimsOf(address _owner) internal view returns (uint256) {
    return manager.balanceOf(_owner, currency0.toId()) + manager.balanceOf(_owner, currency1.toId());
  }

  /// @dev Wins the seat for `_manager` at the floor
  function _seatManager() internal {
    _reader.setRisk(_basket, _NOTCH, false);
    currency1.transfer(_manager, _RENT);
    vm.startPrank(_manager);
    IERC20Minimal(Currency.unwrap(currency1)).approve(address(_seat), _RENT);
    _seat.bid(_basket, _RENT);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
    vm.stopPrank();
  }

  /// @dev Binds the hook to a real oracle, opens the pool with liquidity and stores a fresh grade on a Wednesday
  function _bindGradedOracle() internal returns (HysteresisOracle _oracle) {
    _oracle = new HysteresisOracle(
      address(this), address(new MockAggregator(8)), IStarrRiskOracle.Params(0.97e18, 5 days, 0, 4e18, 1e18)
    );
    _bindHook(_oracle);
    // The hook prices the pool's opening with the oracle's feed for each leg
    (address[] memory _legs,) = IBasket(_basket).legs();
    _oracle.setAsset(_legs[0], _reader.feedOf(_legs[0]), false);
    _initWithLiquidity();
    // 20_502 is a Wednesday; `store` is the write `poke` makes
    vm.warp(20_502 days);
    _oracle.store(_basket, _NOTCH, false);
  }

  function _initWithLiquidity() internal {
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-60, 60, 1e18, 0), '');
  }

  function _swap() internal {
    swapRouter.swap(
      _poolKey,
      SwapParams(true, -int256(_AMOUNT_IN), TickMath.MIN_SQRT_PRICE + 1),
      PoolSwapTest.TestSettings(false, false),
      ''
    );
  }

  function _expectWrapped(bytes4 _callback, bytes4 _error) internal {
    vm.expectRevert(
      abi.encodeWithSelector(
        CustomRevert.WrappedError.selector,
        address(_hook),
        _callback,
        abi.encodeWithSelector(_error),
        abi.encodeWithSelector(Hooks.HookCallFailed.selector)
      )
    );
  }
}
