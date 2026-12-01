// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test, console} from 'forge-std/Test.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolModifyLiquidityTest} from '@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {BalanceDelta} from '@uniswap/v4-core/src/types/BalanceDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';

/// @notice Day-1 go/no-go on Robinhood Chain (4663): real SPY must trade through the real v4 PoolManager
contract IntegrationPreflight is Test {
  address internal constant _POOL_MANAGER = 0x8366a39CC670B4001A1121B8F6A443A643e40951;
  address internal constant _POOL_MANAGER_OWNER = 0x2BAD8182C09F50c8318d769245beA52C32Be46CD;
  address internal constant _CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
  address internal constant _SPY = 0x117cc2133c37B721F49dE2A7a74833232B3B4C0C;
  // Most-used SPY quote among existing v4 pools (Global Dollar); sorts above SPY, so SPY is currency0
  address internal constant _USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
  address internal constant _FEED = 0x319724394D3A0e3669269846abE664Cd621f9f6A;

  // Aligned to spacing 60; roughly SPY at 735 USDG given the 18/6 decimals split
  int24 internal constant _TICK = -210_300;
  int24 internal constant _SPACING = 60;
  // The common fee tiers already have live SPY/USDG pools, so use an unused static fee to get a fresh pool
  uint24 internal constant _FEE = 777;

  PoolKey internal _key;
  PoolSwapTest internal _swapper;
  PoolModifyLiquidityTest internal _liquidity;

  function setUp() public {
    uint256 _block = vm.envOr('FORK_BLOCK', uint256(0));
    if (_block == 0) vm.createSelectFork(vm.rpcUrl('robinhood'));
    else vm.createSelectFork(vm.rpcUrl('robinhood'), _block);
  }

  function test_PoolManager_HasCodeAndOwner() external view {
    // Real size is 24,009 bytes; the floor only guards against a wrong address
    assertGt(_POOL_MANAGER.code.length, 20_000);
    assertEq(IPoolManagerOwner(_POOL_MANAGER).owner(), _POOL_MANAGER_OWNER);
  }

  function test_Create2Deployer_HasCode() external view {
    assertGt(_CREATE2_DEPLOYER.code.length, 0);
  }

  function test_QuoteToken_IsRealUsdg() external view {
    assertGt(_USDG.code.length, 0);
    assertEq(IERC20(_USDG).symbol(), 'USDG');
    assertEq(IERC20(_USDG).decimals(), 6);
    assertEq(IERC20(_SPY).decimals(), 18);
    assertLt(uint160(_SPY), uint160(_USDG));
  }

  function test_RealSpy_SwapsBothWaysThroughPoolManager() external {
    _swapper = new PoolSwapTest(IPoolManager(_POOL_MANAGER));
    _liquidity = new PoolModifyLiquidityTest(IPoolManager(_POOL_MANAGER));
    _key = PoolKey(Currency.wrap(_SPY), Currency.wrap(_USDG), _FEE, _SPACING, IHooks(address(0)));

    // `deal` cannot be trusted on a share-scaled beacon proxy; the PoolManager holds both tokens
    _fund(_SPY, 5e18);
    _fund(_USDG, 1000e6);
    IPoolManager(_POOL_MANAGER).initialize(_key, TickMath.getSqrtPriceAtTick(_TICK));

    uint256 _usdg0 = IERC20(_USDG).balanceOf(address(this));
    uint256 _spy0 = IERC20(_SPY).balanceOf(address(this));
    uint256 _pm0 = IERC20(_SPY).balanceOf(_POOL_MANAGER);
    _liquidity.modifyLiquidity(
      _key, ModifyLiquidityParams({tickLower: _TICK - 600, tickUpper: _TICK + 600, liquidityDelta: 1e14, salt: 0}), ''
    );
    uint256 _added = _spy0 - IERC20(_SPY).balanceOf(address(this));
    assertGt(_added, 0, 'LP pulled no SPY');
    console.log('lp spy in / usdg in', _added, _usdg0 - IERC20(_USDG).balanceOf(address(this)));
    assertEq(IERC20(_SPY).balanceOf(_POOL_MANAGER) - _pm0, _added, 'PM SPY change != LP deposit');

    // SPY leaves the swapper, PoolManager receives exactly that
    uint256 _in = 0.01e18;
    uint256 _usdgBefore = IERC20(_USDG).balanceOf(address(this));
    _spy0 = IERC20(_SPY).balanceOf(address(this));
    _pm0 = IERC20(_SPY).balanceOf(_POOL_MANAGER);
    _swap(true, _in);
    assertEq(_spy0 - IERC20(_SPY).balanceOf(address(this)), _in, 'swapper SPY out');
    assertEq(IERC20(_SPY).balanceOf(_POOL_MANAGER) - _pm0, _in, 'PM SPY in');
    uint256 _usdgOut = IERC20(_USDG).balanceOf(address(this)) - _usdgBefore;
    assertGt(_usdgOut, 0, 'no USDG back');
    console.log('swap1 spy in / usdg out', _in, _usdgOut);

    // SPY enters the swapper: send the USDG back, PoolManager SPY drops by what the swapper gains
    _spy0 = IERC20(_SPY).balanceOf(address(this));
    _pm0 = IERC20(_SPY).balanceOf(_POOL_MANAGER);
    _swap(false, _usdgOut);
    uint256 _spyOut = IERC20(_SPY).balanceOf(address(this)) - _spy0;
    assertGt(_spyOut, 0, 'no SPY back');
    assertEq(_pm0 - IERC20(_SPY).balanceOf(_POOL_MANAGER), _spyOut, 'PM SPY out');
    console.log('swap2 usdg in / spy out', _usdgOut, _spyOut);
    assertLe(_spyOut, _in, 'round trip must not profit');
  }

  function test_Feed_FreshAndDeepEnoughForSeedDays150() external view {
    IAggregatorV3 _feed = IAggregatorV3(_FEED);
    assertEq(_feed.decimals(), 8);
    (, int256 _answer,, uint256 _updatedAt,) = _feed.latestRoundData();
    assertGt(_answer, 0);
    assertLt(block.timestamp - _updatedAt, 1 days, 'latest round is stale');
    console.log('feed answer / age s', uint256(_answer), block.timestamp - _updatedAt);

    // Round 1 of phase 1 must predate the fork block by at least 150 days
    (uint80 _id, int256 _first,, uint256 _firstAt,) = _feed.getRoundData((1 << 64) | 1);
    assertEq(_id, (1 << 64) | 1);
    assertGt(_first, 0);
    assertLe(_firstAt, block.timestamp - 150 days, 'seedDays 150 does not fit');
    console.log('round1 age days', (block.timestamp - _firstAt) / 1 days);
  }

  function _fund(address _token, uint256 _amount) internal {
    vm.prank(_POOL_MANAGER);
    IERC20(_token).transfer(address(this), _amount);
    IERC20(_token).approve(address(_swapper), type(uint256).max);
    IERC20(_token).approve(address(_liquidity), type(uint256).max);
  }

  function _swap(bool _zeroForOne, uint256 _amountIn) internal returns (BalanceDelta) {
    return _swapper.swap(
      _key,
      SwapParams({
        zeroForOne: _zeroForOne,
        amountSpecified: -int256(_amountIn),
        sqrtPriceLimitX96: _zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
      }),
      PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
      ''
    );
  }
}

interface IPoolManagerOwner {
  function owner() external view returns (address);
}
