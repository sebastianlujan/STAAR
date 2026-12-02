// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {BaseHook} from '@openzeppelin/uniswap-hooks/base/BaseHook.sol';
import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {BalanceDelta} from '@uniswap/v4-core/src/types/BalanceDelta.sol';
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from '@uniswap/v4-core/src/types/BeforeSwapDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {IBasket} from 'interfaces/external/IBasket.sol';
import {NavLib} from 'libraries/NavLib.sol';
import {StarrHarness} from 'test/utils/StarrHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrHook is StarrHarness {
  address internal _poolManager = makeAddr('poolManager');
  MockRiskReader internal _reader = new MockRiskReader();
  StarrBasketFactory internal _factory;
  address internal _basket;
  Currency internal _c0;
  Currency internal _c1;
  StarrHook internal _hook;

  function setUp() public {
    // No PoolManager code: the callbacks are called directly, pranked as the PoolManager
    manager = IPoolManager(_poolManager);
    _c1 = _deployQuote();
    _factory = new StarrBasketFactory(IRiskSampler(address(_reader)), _QUOTE);
    _basket = _createBasket(_factory, _reader);
    _c0 = Currency.wrap(_basket);
    _hook = _deploy(_fees());
  }

  function test_WhenThePoolManagerReaderRegistryOrQuoteIsZero() external {
    address[4] memory _args = [_poolManager, address(_reader), address(_factory), _QUOTE];
    for (uint256 _i; _i < 4; ++_i) {
      address[4] memory _zeroed = _args;
      _zeroed[_i] = address(0);
      vm.expectRevert(IStarrHook.StarrHook_ZeroAddress.selector);
      deployCodeTo(
        'StarrHook.sol:StarrHook',
        abi.encode(_zeroed[0], _zeroed[1], _zeroed[2], _zeroed[3], _SPACING, _fees(), _seatConfig()),
        _HOOK
      );
    }
  }

  function test_WhenTheFeesAreNotMonotone() external {
    uint24[12] memory _bad = _fees();
    _bad[7] = _bad[6] - 1;
    vm.expectRevert(IStarrHook.StarrHook_InvalidFees.selector);
    _deploy(_bad);
  }

  function test_WhenAFeeExceedsTheCeiling() external {
    uint24[12] memory _bad = _fees();
    // a 100% swap fee, and 999,999 plus a protocol fee, would make exact-output swaps revert
    _bad[11] = 999_999;
    vm.expectRevert(IStarrHook.StarrHook_InvalidFees.selector);
    _deploy(_bad);
    _bad[11] = LPFeeLibrary.MAX_LP_FEE;
    vm.expectRevert(IStarrHook.StarrHook_InvalidFees.selector);
    _deploy(_bad);
  }

  function test_WhenAFeeEqualsTheCeiling() external {
    uint24[12] memory _top = _fees();
    _top[11] = 999_998;
    assertEq(_deploy(_top).feeByNotch(11), 999_998);
  }

  function test_WhenDeployedAtAnAddressWithoutTheFlags() external {
    address _predicted = vm.computeCreateAddress(address(this), vm.getNonce(address(this)));
    vm.expectRevert(abi.encodeWithSelector(Hooks.HookAddressNotValid.selector, _predicted));
    new StarrHook(IPoolManager(_poolManager), _reader, _factory, _c1, _SPACING, _fees(), _seatConfig());
  }

  function test_WhenTheInputsAreValid() external view {
    assertEq(address(_hook.RISK_READER()), address(_reader));
    assertEq(address(_hook.REGISTRY()), address(_factory));
    assertEq(Currency.unwrap(_hook.QUOTE()), _QUOTE);
    assertEq(_hook.TICK_SPACING(), _SPACING);
    for (uint8 _n; _n < 12; ++_n) {
      assertEq(_hook.feeByNotch(_n), _fees()[_n]);
    }

    IStarrSeatAuction _seat = _hook.SEATS();
    assertEq(_seat.HOOK(), address(_hook));
    assertEq(_seat.AUCTION_DURATION(), 15 minutes);
    assertEq(_seat.TERM_DURATION(), 1 days);
    assertEq(_seat.KEEPER_TIP(), 0.05e6);
    for (uint8 _n; _n < 12; ++_n) {
      assertEq(_seat.minRent(_n), _seatConfig().minRent[_n]);
    }
  }

  function test_WhenReadingABasketsPoolKey() external view {
    assertEq(abi.encode(_hook.poolKeyOf(_basket)), abi.encode(_key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING)));
  }

  function test_WhenReadingPermissions() external view {
    Hooks.Permissions memory _p = _hook.getHookPermissions();
    assertTrue(_p.beforeInitialize);
    assertTrue(_p.beforeAddLiquidity);
    assertTrue(_p.beforeRemoveLiquidity);
    assertTrue(_p.beforeSwap);
    assertTrue(_p.afterSwap);
    assertTrue(_p.afterSwapReturnDelta);
    assertFalse(_p.afterInitialize);
    assertFalse(_p.afterAddLiquidity);
    assertFalse(_p.afterRemoveLiquidity);
    assertFalse(_p.beforeDonate);
    assertFalse(_p.afterDonate);
    assertFalse(_p.beforeSwapReturnDelta);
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

    vm.expectRevert(BaseHook.NotPoolManager.selector);
    _hook.beforeInitialize(address(this), _k, 0);
    vm.expectRevert(BaseHook.NotPoolManager.selector);
    _hook.beforeSwap(address(this), _k, _params, '');
    vm.expectRevert(BaseHook.NotPoolManager.selector);
    _hook.afterSwap(address(this), _k, _params, BalanceDelta.wrap(0), '');
    vm.expectRevert(BaseHook.NotPoolManager.selector);
    _hook.beforeAddLiquidity(address(this), _k, _liquidity(1), '');
    vm.expectRevert(BaseHook.NotPoolManager.selector);
    _hook.beforeRemoveLiquidity(address(this), _k, _liquidity(-1), '');
  }

  function test_WhenTheKeyIsABasketsPoolKey() external {
    PoolKey memory _k = _hook.poolKeyOf(_basket);
    vm.prank(_poolManager);
    bytes4 _selector = _hook.beforeInitialize(address(this), _k, 1 << 96);
    assertEq(_selector, IHooks.beforeInitialize.selector);
  }

  function test_WhenCurrency0IsNotAFactoryBasket() external {
    PoolKey memory _k = _hook.poolKeyOf(makeAddr('token'));
    vm.prank(_poolManager);
    vm.expectRevert(IStarrHook.StarrHook_InvalidPoolKey.selector);
    _hook.beforeInitialize(address(this), _k, 1 << 96);
  }

  function test_WhenTheQuoteTickSpacingOrFeeDiffers() external {
    PoolKey[3] memory _keys = [
      _key(_c0, Currency.wrap(address(0x3000)), LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING),
      _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, 10),
      _key(_c0, _c1, 3000, _SPACING)
    ];
    for (uint256 _i; _i < _keys.length; ++_i) {
      vm.prank(_poolManager);
      vm.expectRevert(IStarrHook.StarrHook_InvalidPoolKey.selector);
      _hook.beforeInitialize(address(this), _keys[_i], 1 << 96);
    }
  }

  function test_WhenThePriceIsMoreThanOnePercentFromTheBasketsNAV() external {
    PoolKey memory _k = _hook.poolKeyOf(_twoLegBasket());
    // 1.045% above and below the NAV of 22
    uint256[2] memory _prices = [uint256(22.23e18), 21.77e18];
    for (uint256 _i; _i < 2; ++_i) {
      vm.prank(_poolManager);
      vm.expectRevert(IStarrHook.StarrHook_InvalidPrice.selector);
      _hook.beforeInitialize(address(this), _k, NavLib.sqrtPriceX96(_prices[_i], 18, 18, 18));
    }
  }

  function test_WhenThePriceIsWithinOnePercentOfTheBasketsNAV() external {
    PoolKey memory _k = _hook.poolKeyOf(_twoLegBasket());
    // 0.955% above and below the NAV of 22
    uint256[2] memory _prices = [uint256(22.21e18), 21.79e18];
    for (uint256 _i; _i < 2; ++_i) {
      vm.prank(_poolManager);
      assertEq(
        _hook.beforeInitialize(address(this), _k, NavLib.sqrtPriceX96(_prices[_i], 18, 18, 18)),
        IHooks.beforeInitialize.selector
      );
    }
  }

  function test_WhenALegsFeedIsNotPositiveOrStale() external {
    PoolKey memory _k = _hook.poolKeyOf(_basket);
    (address[] memory _legs,) = IBasket(_basket).legs();
    MockAggregator _feed = MockAggregator(_legs[0]);
    // Day 20_503 is a Thursday, when a feed may be 25 hours old
    vm.warp(20_503 days + 12 hours);
    _feed.setRound(2, 0, block.timestamp);
    _expectInvalidFeed(_k, address(_feed));
    _feed.setRound(3, -1, block.timestamp);
    _expectInvalidFeed(_k, address(_feed));
    _feed.setRound(4, 1e8, block.timestamp - 25 hours - 1);
    _expectInvalidFeed(_k, address(_feed));
    _feed.setRound(5, 1e8, block.timestamp - 25 hours);
    vm.prank(_poolManager);
    assertEq(_hook.beforeInitialize(address(this), _k, 1 << 96), IHooks.beforeInitialize.selector);
    // Day 20_507 is a Monday, when it may be 73 hours old
    vm.warp(20_507 days + 12 hours);
    _feed.setRound(6, 1e8, block.timestamp - 73 hours - 1);
    _expectInvalidFeed(_k, address(_feed));
    _feed.setRound(7, 1e8, block.timestamp - 73 hours);
    vm.prank(_poolManager);
    assertEq(_hook.beforeInitialize(address(this), _k, 1 << 96), IHooks.beforeInitialize.selector);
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

  function test_WhenAManagerIsSeated() external {
    _reader.setRisk(_basket, 5, false);
    vm.mockCall(address(_hook.SEATS()), abi.encodeCall(IStarrSeatAuction.manager, (_basket)), abi.encode(address(1)));
    vm.prank(_poolManager);
    (,, uint24 _fee) =
      _hook.beforeSwap(address(this), _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING), _swap(), '');
    assertEq(_fee, LPFeeLibrary.OVERRIDE_FEE_FLAG);
  }

  function test_WhenNoManagerIsSeatedAfterASwap() external {
    // the PoolManager has no code, so a mint would revert
    vm.prank(_poolManager);
    (bytes4 _selector, int128 _delta) = _hook.afterSwap(
      address(this), _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING), _swap(), BalanceDelta.wrap(-1), ''
    );
    assertEq(_selector, IHooks.afterSwap.selector);
    assertEq(_delta, 0);
  }

  function test_WhenASwapOrLiquidityChangeBegins() external {
    PoolKey memory _k = _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING);
    _reader.setRisk(_basket, 5, false);
    bytes memory _accrue = abi.encodeCall(IStarrSeatAuction.accrue, (_basket));
    vm.startPrank(_poolManager);
    vm.expectCall(address(_hook.SEATS()), _accrue);
    assertEq(_hook.beforeAddLiquidity(address(this), _k, _liquidity(1), ''), IHooks.beforeAddLiquidity.selector);
    vm.expectCall(address(_hook.SEATS()), _accrue);
    assertEq(_hook.beforeRemoveLiquidity(address(this), _k, _liquidity(-1), ''), IHooks.beforeRemoveLiquidity.selector);
    vm.expectCall(address(_hook.SEATS()), _accrue);
    _hook.beforeSwap(address(this), _k, _swap(), '');
    vm.stopPrank();
  }

  function test_WhenTheAccrualReverts() external {
    PoolKey memory _k = _key(_c0, _c1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING);
    _reader.setRisk(_basket, 5, false);
    vm.mockCallRevert(address(_hook.SEATS()), abi.encodeWithSelector(IStarrSeatAuction.accrue.selector), 'any');
    vm.startPrank(_poolManager);
    assertEq(_hook.beforeAddLiquidity(address(this), _k, _liquidity(1), ''), IHooks.beforeAddLiquidity.selector);
    assertEq(_hook.beforeRemoveLiquidity(address(this), _k, _liquidity(-1), ''), IHooks.beforeRemoveLiquidity.selector);
    (bytes4 _selector,, uint24 _fee) = _hook.beforeSwap(address(this), _k, _swap(), '');
    vm.stopPrank();
    assertEq(_selector, IHooks.beforeSwap.selector);
    assertEq(_fee, _fees()[5] | LPFeeLibrary.OVERRIDE_FEE_FLAG);
  }

  function test_WhenTheFeesAreValid(uint24[12] memory _raw) external {
    uint24[12] memory _sorted;
    uint24 _previous;
    for (uint256 _i; _i < 12; ++_i) {
      // monotone by construction: each fee is bounded below by the previous one
      _sorted[_i] = uint24(bound(_raw[_i], _previous, 999_998));
      _previous = _sorted[_i];
    }
    StarrHook _fuzzed = _deploy(_sorted);

    uint24 _last;
    for (uint8 _n; _n < 12; ++_n) {
      uint24 _fee = _fuzzed.feeByNotch(_n);
      assertEq(_fee, _sorted[_n]);
      assertLe(_fee, 999_998);
      assertGe(_fee, _last);
      _last = _fee;
    }
  }

  function test_WhenCallingAnAdminSelector() external {
    bytes[4] memory _calls = [
      abi.encodeWithSignature('owner()'),
      abi.encodeWithSignature('transferOwnership(address)', address(this)),
      abi.encodeWithSignature('setFees(uint24[12])', _fees()),
      abi.encodeWithSignature('setRiskReader(address)', address(this))
    ];
    for (uint256 _i; _i < _calls.length; ++_i) {
      (bool _ok,) = address(_hook).call(_calls[_i]);
      assertFalse(_ok);
    }
  }

  /// @dev A basket worth 22 quote a share: 2 legs at 10 on an 8-decimal feed, half a leg at 4 on an 18-decimal feed
  function _twoLegBasket() internal returns (address) {
    address[] memory _legs = new address[](2);
    uint256[] memory _units = new uint256[](2);
    (uint8[2] memory _decimals, int256[2] memory _answers) = ([8, 18], [int256(10e8), 4e18]);
    _units[0] = 2e18;
    _units[1] = 0.5e18;
    for (uint256 _i; _i < 2; ++_i) {
      MockAggregator _feed = new MockAggregator(_decimals[_i]);
      _feed.setRound(1, _answers[_i], block.timestamp);
      _legs[_i] = address(_feed);
      _reader.setFeed(_legs[_i], address(_feed));
    }
    return _createBasket(_factory, _legs, _units);
  }

  function _expectInvalidFeed(PoolKey memory _k, address _feed) internal {
    vm.prank(_poolManager);
    vm.expectRevert(abi.encodeWithSelector(IStarrHook.StarrHook_InvalidFeed.selector, _feed));
    _hook.beforeInitialize(address(this), _k, 1 << 96);
  }

  function _liquidity(int256 _delta) internal pure returns (ModifyLiquidityParams memory) {
    return ModifyLiquidityParams(-60, 60, _delta, 0);
  }

  function _swap() internal pure returns (SwapParams memory) {
    return SwapParams(true, -1e18, 0);
  }

  function _deploy(uint24[12] memory _f) internal returns (StarrHook _h) {
    deployCodeTo(
      'StarrHook.sol:StarrHook', abi.encode(_poolManager, _reader, _factory, _c1, _SPACING, _f, _seatConfig()), _HOOK
    );
    _h = StarrHook(_HOOK);
  }

  function _fees() internal pure returns (uint24[12] memory _f) {
    for (uint24 _n; _n < 12; ++_n) {
      _f[_n] = 500 + 500 * _n;
    }
  }

  function _seatConfig() internal pure returns (IStarrSeatAuction.Config memory _c) {
    _c.auctionDuration = 15 minutes;
    _c.termDuration = 1 days;
    _c.keeperTip = 0.05e6;
    for (uint256 _n; _n < 12; ++_n) {
      _c.minRent[_n] = 10e6 * (_n + 1);
    }
  }

  function _key(Currency _a, Currency _b, uint24 _fee, int24 _spacing) internal view returns (PoolKey memory) {
    return PoolKey(_a, _b, _fee, _spacing, IHooks(address(_hook)));
  }
}
