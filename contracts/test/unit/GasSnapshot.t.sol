// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {BalanceDelta} from '@uniswap/v4-core/src/types/BalanceDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {MockERC20} from 'solmate/src/test/utils/mocks/MockERC20.sol';
import {StarrHarness} from 'test/utils/StarrHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockStockToken} from 'test/utils/mocks/MockStockToken.sol';

/// @notice Gas snapshots, in `snapshots/`. Only `--isolate` runs give each call its own transaction, so check or
///         update them with `pnpm test:gas`; plain runs do not write them
contract UnitGasSnapshot is StarrHarness {
  // 20_500 is a Monday
  uint40 internal constant _MON = 20_500;
  uint256 internal constant _RENT = 100;

  // the market and three legs: a 4-feed day
  MockAggregator[4] internal _feeds;
  StarrRiskOracle internal _oracle;
  address internal _basket;
  Currency internal _quote;
  StarrHook internal _hook;
  PoolKey internal _poolKey;

  function setUp() public {
    deployHarness();
    _feeds = [new MockAggregator(8), new MockAggregator(8), new MockAggregator(8), new MockAggregator(8)];
    _oracle =
      new StarrRiskOracle(address(this), address(_feeds[0]), IStarrRiskOracle.Params(0.97e18, 5 days, 0, 4e18, 1e18));
    address[] memory _tokens = new address[](3);
    uint256[] memory _units = new uint256[](3);
    for (uint256 _i; _i < 3; ++_i) {
      _tokens[_i] = address(new MockStockToken());
      // about 101 USD a leg at the pool's opening, so the NAV is near one quote and the pool opens at tick 0
      _units[_i] = 0.0033e18;
      _oracle.setAsset(_tokens[_i], address(_feeds[_i + 1]), false);
    }
    _quote = _deployQuote();
    _oracle.lock();
    StarrBasketFactory _factory = new StarrBasketFactory(_oracle, _QUOTE);
    _basket = _createBasket(_factory, _tokens, _units);
    _sampleDay(_MON);
    _sampleDay(_MON + 1);
    _oracle.poke(_basket);

    _hook = _deployHook(address(_factory), _oracle, _RENT);
    _poolKey = _hook.poolKeyOf(_basket);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-60, 60, 1e18, 0), '');
    MockERC20(_QUOTE).approve(address(_hook.SEATS()), type(uint256).max);
  }

  function test_Gas_Oracle() external {
    _oracle.riskOf(_basket);
    vm.snapshotGasLastCall('riskOf cold');
    _oracle.poke(_basket);
    vm.snapshotGasLastCall('poke 3 legs');
    _sampleDay(_MON + 2);
    vm.snapshotGasLastCall('sample 4 feeds');
  }

  function test_Gas_Swap() external {
    SwapParams memory _params = SwapParams(true, -1e14, TickMath.MIN_SQRT_PRICE + 1);
    // a staticcall is not isolated, so this is the callback's own cost, as inside a swap, without a transaction's
    vm.prank(address(manager));
    (bool _ok,) =
      address(_hook).staticcall(abi.encodeCall(IHooks.beforeSwap, (address(swapRouter), _poolKey, _params, '')));
    assertTrue(_ok);
    vm.snapshotGasLastCall('beforeSwap');
    // unseated it only reads the manager; seated, the claims it mints show in `swap seated`
    vm.prank(address(manager));
    (_ok,) = address(_hook)
      .staticcall(abi.encodeCall(IHooks.afterSwap, (address(swapRouter), _poolKey, _params, BalanceDelta.wrap(0), '')));
    assertTrue(_ok);
    vm.snapshotGasLastCall('afterSwap unseated');
    swapRouter.swap(_poolKey, _params, PoolSwapTest.TestSettings(false, false), '');
    vm.snapshotGasLastCall('swap unseated');
    _modifyLiquidity(1e18);
    vm.snapshotGasLastCall('add liquidity unseated');
    _modifyLiquidity(-1e18);
    vm.snapshotGasLastCall('remove liquidity unseated');

    IStarrSeatAuction _seat = _hook.SEATS();
    // the opening bid prices the pool's LVR, above `_RENT` here; `--isolate` keeps this read out of the bid's cost
    _seat.bid(_basket, FixedPointMathLib.max(_RENT, _seat.lvrRent(_basket)));
    vm.snapshotGasLastCall('bid');
    skip(_AUCTION);
    _seat.settle(_basket);
    vm.snapshotGasLastCall('settle');
    // each seated step comes an hour after the last, so the hook first donates that hour of rent
    skip(1 hours);
    swapRouter.swap(_poolKey, _params, PoolSwapTest.TestSettings(false, false), '');
    vm.snapshotGasLastCall('swap seated');
    swapRouter.swap(_poolKey, _params, PoolSwapTest.TestSettings(false, false), '');
    vm.snapshotGasLastCall('swap seated same block');
    manager.setOperator(address(_seat), true);
    _seat.claimFees(_quote, manager.balanceOf(address(this), _quote.toId()));
    vm.snapshotGasLastCall('claimFees');
    skip(1 hours);
    _modifyLiquidity(1e18);
    vm.snapshotGasLastCall('add liquidity seated');
    skip(1 hours);
    _modifyLiquidity(-1e18);
    vm.snapshotGasLastCall('remove liquidity seated');
    skip(1 hours);
    _seat.drip(_basket);
    vm.snapshotGasLastCall('drip');
  }

  function test_Gas_HookInitcode() external {
    // changes with any edit to the hook or the auction it deploys, and with it the mined hook address
    vm.snapshotValue('StarrHook initcode hash', uint256(keccak256(type(StarrHook).creationCode)));
  }

  /// @dev Adds or removes a second LP's position around the price
  function _modifyLiquidity(int256 _delta) internal {
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-120, 120, _delta, bytes32(uint256(1))), '');
  }

  /// @dev Writes a round 60 seconds before the day's grid time on every feed, with a new price each day, and samples
  function _sampleDay(uint40 _day) internal {
    vm.warp(_oracle.gridTime(_day));
    uint80 _id = uint80((1 << 64) | (_day - _MON + 1));
    uint80[] memory _hints = new uint80[](4);
    for (uint256 _i; _i < 4; ++_i) {
      _feeds[_i].setRound(_id, int256(100e8 + uint256(_day - _MON) * (1e8 + _i * 1e7)), block.timestamp - 60);
      _hints[_i] = _id;
    }
    _oracle.sample(_hints);
  }
}
