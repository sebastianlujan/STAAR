// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {CustomRevert} from '@uniswap/v4-core/src/libraries/CustomRevert.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrHookPoolManager is PoolManagerHarness {
  int24 internal constant _SPACING = 60;
  uint8 internal constant _NOTCH = 5;
  uint256 internal constant _AMOUNT_IN = 1e14;

  address internal _basket = makeAddr('basket');
  MockRiskReader internal _reader = new MockRiskReader();
  StarrHook internal _hook;
  PoolKey internal _poolKey;

  function setUp() public {
    deployHarness();
    address _where = address(uint160(0x4444 << 144) | Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG);
    uint24[12] memory _fees;
    for (uint24 _n; _n < 12; ++_n) {
      _fees[_n] = 500 + 500 * _n;
    }
    deployCodeTo(
      'StarrHook.sol:StarrHook',
      abi.encode(address(manager), _reader, _basket, currency0, currency1, _SPACING, _fees),
      _where
    );
    _hook = StarrHook(_where);
    _poolKey = PoolKey(currency0, currency1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING, IHooks(_where));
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
