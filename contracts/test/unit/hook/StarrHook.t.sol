// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from '@uniswap/v4-core/src/types/BeforeSwapDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {ImmutableState} from '@uniswap/v4-periphery/src/base/ImmutableState.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrHook is Test {
  uint160 internal constant _FLAGS = Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG;
  int24 internal constant _SPACING = 60;

  address internal _poolManager = makeAddr('poolManager');
  address internal _basket = makeAddr('basket');
  Currency internal _c0 = Currency.wrap(address(0x1000));
  Currency internal _c1 = Currency.wrap(address(0x2000));
  MockRiskReader internal _reader = new MockRiskReader();
  StarrHook internal _hook;

  function setUp() public {
    _hook = _deploy(_fees());
  }

  function test_WhenAManagerReaderOrBasketIsZero() external {
    vm.expectRevert(IStarrHook.StarrHook_ZeroAddress.selector);
    deployCodeTo(
      'StarrHook.sol:StarrHook', abi.encode(address(0), _reader, _basket, _c0, _c1, _SPACING, _fees()), _hookAddress()
    );
    vm.expectRevert(IStarrHook.StarrHook_ZeroAddress.selector);
    deployCodeTo(
      'StarrHook.sol:StarrHook',
      abi.encode(_poolManager, address(0), _basket, _c0, _c1, _SPACING, _fees()),
      _hookAddress()
    );
    vm.expectRevert(IStarrHook.StarrHook_ZeroAddress.selector);
    deployCodeTo(
      'StarrHook.sol:StarrHook',
      abi.encode(_poolManager, _reader, address(0), _c0, _c1, _SPACING, _fees()),
      _hookAddress()
    );
  }

  function test_WhenTheFeesAreNotMonotone() external {
    uint24[12] memory _bad = _fees();
    _bad[7] = _bad[6] - 1;
    vm.expectRevert(IStarrHook.StarrHook_InvalidFees.selector);
    _deploy(_bad);
  }

  function test_WhenAFeeExceedsMaxLpFee() external {
    uint24[12] memory _bad = _fees();
    _bad[11] = LPFeeLibrary.MAX_LP_FEE + 1;
    vm.expectRevert(IStarrHook.StarrHook_InvalidFees.selector);
    _deploy(_bad);
  }

  function test_WhenDeployedAtAnAddressWithoutTheFlags() external {
    address _predicted = vm.computeCreateAddress(address(this), vm.getNonce(address(this)));
    vm.expectRevert(abi.encodeWithSelector(Hooks.HookAddressNotValid.selector, _predicted));
    new StarrHook(IPoolManager(_poolManager), _reader, _basket, _c0, _c1, _SPACING, _fees());
  }

  function test_WhenTheInputsAreValid() external view {
    assertEq(address(_hook.RISK_READER()), address(_reader));
    assertEq(_hook.BASKET(), _basket);
    assertEq(Currency.unwrap(_hook.CURRENCY0()), Currency.unwrap(_c0));
    assertEq(Currency.unwrap(_hook.CURRENCY1()), Currency.unwrap(_c1));
    assertEq(_hook.TICK_SPACING(), _SPACING);
    for (uint8 _n; _n < 12; ++_n) {
      assertEq(_hook.feeByNotch(_n), _fees()[_n]);
    }
  }

  function test_WhenReadingPermissions() external view {
    Hooks.Permissions memory _p = _hook.getHookPermissions();
    assertTrue(_p.beforeInitialize);
    assertTrue(_p.beforeSwap);
    assertFalse(_p.afterInitialize);
    assertFalse(_p.beforeAddLiquidity);
    assertFalse(_p.afterAddLiquidity);
    assertFalse(_p.beforeRemoveLiquidity);
    assertFalse(_p.afterRemoveLiquidity);
    assertFalse(_p.afterSwap);
    assertFalse(_p.beforeDonate);
    assertFalse(_p.afterDonate);
    assertFalse(_p.beforeSwapReturnDelta);
    assertFalse(_p.afterSwapReturnDelta);
    assertFalse(_p.afterAddLiquidityReturnDelta);
    assertFalse(_p.afterRemoveLiquidityReturnDelta);
  }

  function test_WhenTheNotchIsAbove11() external view {
    assertEq(_hook.feeByNotch(12), _hook.feeByNotch(11));
    assertEq(_hook.feeByNotch(255), _hook.feeByNotch(11));
  }

  function test_WhenTheCallerIsNotThePoolManager() external {
    PoolKey memory _k = _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING);
    SwapParams memory _params;

    vm.expectRevert(ImmutableState.NotPoolManager.selector);
    _hook.beforeInitialize(address(this), _k, 0);
    vm.expectRevert(ImmutableState.NotPoolManager.selector);
    _hook.beforeSwap(address(this), _k, _params, '');
  }

  function test_WhenTheKeyIsBoundAndDynamic() external {
    vm.prank(_poolManager);
    bytes4 _selector = _hook.beforeInitialize(address(this), _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING), 0);
    assertEq(_selector, IHooks.beforeInitialize.selector);
  }

  function test_WhenTheKeyDiffers() external {
    Currency _other = Currency.wrap(address(0x3000));
    PoolKey[4] memory _keys = [
      _key(_other, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING),
      _key(_c0, _other, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING),
      _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, 10),
      _key(_c0, _c1, 3000, _SPACING)
    ];
    for (uint256 _i; _i < _keys.length; ++_i) {
      vm.prank(_poolManager);
      vm.expectRevert(IStarrHook.StarrHook_InvalidPoolKey.selector);
      _hook.beforeInitialize(address(this), _keys[_i], 0);
    }
  }

  function test_WhenTheBasketIsFrozenOrNeverPoked() external {
    PoolKey memory _k = _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING);
    SwapParams memory _params;

    vm.prank(_poolManager);
    vm.expectRevert(IStarrHook.StarrHook_Frozen.selector);
    _hook.beforeSwap(address(this), _k, _params, '');

    _reader.setRisk(_basket, 3, true);
    vm.prank(_poolManager);
    vm.expectRevert(IStarrHook.StarrHook_Frozen.selector);
    _hook.beforeSwap(address(this), _k, _params, '');
  }

  function test_WhenTheBasketIsNotFrozen() external {
    PoolKey memory _k = _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING);
    SwapParams memory _params;

    for (uint8 _n; _n < 12; ++_n) {
      _reader.setRisk(_basket, _n, false);
      vm.prank(_poolManager);
      (bytes4 _selector, BeforeSwapDelta _delta, uint24 _fee) = _hook.beforeSwap(address(this), _k, _params, '');
      assertEq(_selector, IHooks.beforeSwap.selector);
      assertEq(BeforeSwapDelta.unwrap(_delta), BeforeSwapDelta.unwrap(BeforeSwapDeltaLibrary.ZERO_DELTA));
      assertEq(_fee, _fees()[_n] | LPFeeLibrary.OVERRIDE_FEE_FLAG);
    }
  }

  function test_WhenTheFeesAreValid(uint24[12] memory _raw) external {
    uint24[12] memory _sorted;
    uint24 _previous;
    for (uint256 _i; _i < 12; ++_i) {
      // monotone by construction: each fee is bounded below by the previous one
      _sorted[_i] = uint24(bound(_raw[_i], _previous, LPFeeLibrary.MAX_LP_FEE));
      _previous = _sorted[_i];
    }
    StarrHook _fuzzed = _deploy(_sorted);

    uint24 _last;
    for (uint8 _n; _n < 12; ++_n) {
      uint24 _fee = _fuzzed.feeByNotch(_n);
      assertEq(_fee, _sorted[_n]);
      assertLe(_fee, LPFeeLibrary.MAX_LP_FEE);
      assertGe(_fee, _last);
      _last = _fee;
    }
  }

  function _deploy(uint24[12] memory _f) internal returns (StarrHook _h) {
    address _where = _hookAddress();
    deployCodeTo('StarrHook.sol:StarrHook', abi.encode(_poolManager, _reader, _basket, _c0, _c1, _SPACING, _f), _where);
    _h = StarrHook(_where);
  }

  function _hookAddress() internal pure returns (address) {
    return address(uint160(0x4444 << 144) | _FLAGS);
  }

  function _fees() internal pure returns (uint24[12] memory _f) {
    for (uint24 _n; _n < 12; ++_n) {
      _f[_n] = 500 + 500 * _n;
    }
  }

  function _key(Currency _a, Currency _b, uint24 _fee, int24 _spacing) internal view returns (PoolKey memory) {
    return PoolKey(_a, _b, _fee, _spacing, IHooks(address(_hook)));
  }
}
