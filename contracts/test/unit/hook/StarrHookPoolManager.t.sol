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
import {StarrHook} from 'contracts/StarrHook.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {HysteresisOracle} from 'test/unit/oracle/Hysteresis.t.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrHookPoolManager is PoolManagerHarness {
  int24 internal constant _SPACING = 60;
  uint8 internal constant _NOTCH = 5;
  uint256 internal constant _AMOUNT_IN = 1e14;
  uint24 internal constant _CAP = 500;
  uint40 internal constant _AUCTION = 15 minutes;
  uint256 internal constant _RENT = 100;

  address internal _basket = makeAddr('basket');
  address internal _manager = makeAddr('manager');
  MockRiskReader internal _reader = new MockRiskReader();
  StarrHook internal _hook;
  IStarrSeatAuction internal _seat;
  PoolKey internal _poolKey;

  function setUp() public {
    deployHarness();
    _deployHook(_reader);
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
    _poolKey.currency1 = Currency.wrap(address(uint160(Currency.unwrap(currency1)) + 1));
    _expectWrapped(IHooks.beforeInitialize.selector, IStarrHook.StarrHook_InvalidPoolKey.selector);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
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
    HysteresisOracle _oracle = new HysteresisOracle(
      address(this), address(new MockAggregator(8)), IStarrRiskOracle.Params(0.97e18, 5 days, 0, 4e18, 1e18)
    );
    _deployHook(_oracle);
    _initWithLiquidity();
    // 20_502 is a Wednesday; `store` is the write `poke` makes
    vm.warp(20_502 days);
    _oracle.store(_basket, _NOTCH, false);

    skip(25 hours);
    _swap();
    // No poke since: the grade is now older than the max age
    skip(1);
    _expectWrapped(IHooks.beforeSwap.selector, IStarrHook.StarrHook_Frozen.selector);
    _swap();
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

    uint256 _fee = _swapAndCheck(true, true, _AMOUNT_IN, address(_seat), _CAP);
    // the cap on the output, which is the input less the 0.3% LP fee
    assertApproxEqRel(_fee, _AMOUNT_IN * 997 / 1000 * _CAP / 1e6, 0.001e18);
  }

  function test_Swap_WhenAManagerIsSeated() external {
    _initWithLiquidity();
    _seatManager();

    assertGt(_swapAndCheck(true, true, _AMOUNT_IN, _manager, _CAP), 0);
    assertEq(manager.balanceOf(address(_seat), currency1.toId()), 0, 'nothing escrowed');
  }

  function test_Swap_WhenTheManagerCodeReverts() external {
    _initWithLiquidity();
    _seatManager();
    vm.etch(_manager, hex'fe');

    assertGt(_swapAndCheck(false, true, _AMOUNT_IN, _manager, _CAP), 0);
  }

  /// forge-config: default.fuzz.runs = 10000
  function test_Swap_WhenFuzzed(bool _zeroForOne, bool _exactIn, uint256 _amount, bool _seated) external {
    _initWithLiquidity();
    _amount = bound(_amount, 1, 1e15);
    _reader.setRisk(_basket, _NOTCH, false);
    if (_seated) _seatManager();

    _swapAndCheck(_zeroForOne, _exactIn, _amount, _seated ? _manager : address(_seat), _CAP);
  }

  function test_Drip_WhenTheUnseatedFeeIsEscrowed() external {
    _initWithLiquidity();
    _reader.setRisk(_basket, _NOTCH, false);
    uint256 _fee = _swapAndCheck(true, true, _AMOUNT_IN, address(_seat), _CAP);
    (, uint256 _growthBefore) = StateLibrary.getFeeGrowthGlobals(manager, _poolKey.toId());
    assertEq(_growthBefore, 0, 'the LP fee is on currency0');

    _seat.drip();
    (, uint256 _growth1) = StateLibrary.getFeeGrowthGlobals(manager, _poolKey.toId());
    assertApproxEqAbs((_growth1 * StateLibrary.getLiquidity(manager, _poolKey.toId())) >> 128, _fee, 1);
    assertEq(manager.balanceOf(address(_seat), currency1.toId()), 0);
  }

  function test_ClaimFees_WhenTheManagerClaimsItsFees() external {
    _initWithLiquidity();
    _seatManager();
    uint256 _fee = _swapAndCheck(true, true, _AMOUNT_IN, _manager, _CAP);

    vm.startPrank(_manager);
    manager.setOperator(address(_seat), true);
    _seat.claimFees(currency1, _fee);
    vm.stopPrank();
    assertEq(currency1.balanceOf(_manager), _fee);
    assertEq(manager.balanceOf(_manager, currency1.toId()), 0);
  }

  /// @dev Deploys the hook at its flag address, bound to `_riskReader`, and rebuilds the pool key
  function _deployHook(IRiskReader _riskReader) internal {
    address _where = address(
      uint160(0x4444 << 144) | Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
        | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG
    );
    uint24[12] memory _fees;
    IStarrSeatAuction.Config memory _config;
    _config.auctionDuration = _AUCTION;
    _config.termDuration = 1 days;
    for (uint24 _n; _n < 12; ++_n) {
      _fees[_n] = 500 + 500 * _n;
      _config.minRent[_n] = _RENT;
    }
    deployCodeTo(
      'StarrHook.sol:StarrHook',
      abi.encode(address(manager), _riskReader, _basket, currency0, currency1, _SPACING, _fees, _config),
      _where
    );
    _hook = StarrHook(_where);
    _seat = _hook.SEAT();
    _poolKey = PoolKey(currency0, currency1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING, IHooks(_where));
  }

  /// @dev Swaps and checks the fee against the pool's own delta, read from the Swap event before the hook delta
  function _swapAndCheck(
    bool _zeroForOne,
    bool _exactIn,
    uint256 _amount,
    address _beneficiary,
    uint24 _rate
  ) internal returns (uint256 _fee) {
    bool _unspecified1 = _exactIn == _zeroForOne;
    uint256 _feeId = (_unspecified1 ? currency1 : currency0).toId();
    uint256 _claimsBefore = manager.balanceOf(_beneficiary, _feeId);
    uint256 _totalBefore = _claimsOf(_beneficiary);
    (BalanceDelta _paid, BalanceDelta _raw,) = _poolSwap(_zeroForOne, _exactIn, _amount);

    int256 _rawUnspecified = _unspecified1 ? _raw.amount1() : _raw.amount0();
    _fee = FixedPointMathLib.abs(_rawUnspecified) * _rate / 1e6;
    assertLe(_fee, FixedPointMathLib.abs(_rawUnspecified) * _CAP / 1e6, 'fee above the cap');
    assertEq(manager.balanceOf(_beneficiary, _feeId) - _claimsBefore, _fee, 'fee on the unspecified currency');
    assertEq(_claimsOf(_beneficiary) - _totalBefore, _fee, 'fee on the specified currency');
    assertEq(_claimsOf(address(_hook)), 0, 'hook holds claims');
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
    _seat.bid(_RENT);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle();
    vm.stopPrank();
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
