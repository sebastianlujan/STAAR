// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IERC20Minimal} from '@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {FixedBasket} from 'contracts/FixedBasket.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockStockToken} from 'test/utils/mocks/MockStockToken.sol';

/// @notice Gas snapshots, in `snapshots/`. Only `--isolate` runs give each call its own transaction, so check or
///         update them with `pnpm test:gas`; plain runs do not write them
contract UnitGasSnapshot is PoolManagerHarness {
  // 20_500 is a Monday
  uint40 internal constant _MON = 20_500;
  uint256 internal constant _RENT = 100;
  uint40 internal constant _AUCTION = 15 minutes;

  // the market and three legs: a 4-feed day
  MockAggregator[4] internal _feeds;
  StarrRiskOracle internal _oracle;
  address internal _basket;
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
      _units[_i] = 1;
      _oracle.setAsset(_tokens[_i], address(_feeds[_i + 1]), false);
    }
    _basket = address(new FixedBasket(_tokens, _units));
    _sampleDay(_MON);
    _sampleDay(_MON + 1);
    _oracle.poke(_basket);

    uint24[12] memory _fees;
    IStarrSeatAuction.Config memory _config;
    _config.auctionDuration = _AUCTION;
    _config.termDuration = 1 days;
    for (uint24 _n; _n < 12; ++_n) {
      _fees[_n] = 500 + 500 * _n;
      _config.minRent[_n] = _RENT;
    }
    address _where = address(
      uint160(0x4444 << 144) | Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
        | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG
    );
    deployCodeTo(
      'StarrHook.sol:StarrHook',
      abi.encode(address(manager), _oracle, _basket, currency0, currency1, 60, _fees, _config),
      _where
    );
    _hook = StarrHook(_where);
    _poolKey = PoolKey(currency0, currency1, LPFeeLibrary.DYNAMIC_FEE_FLAG, 60, IHooks(_where));
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-60, 60, 1e18, 0), '');
    IERC20Minimal(Currency.unwrap(currency1)).approve(address(_hook.SEAT()), type(uint256).max);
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
    swapRouter.swap(_poolKey, _params, PoolSwapTest.TestSettings(false, false), '');
    vm.snapshotGasLastCall('swap unseated');

    IStarrSeatAuction _seat = _hook.SEAT();
    _seat.bid(_RENT);
    vm.snapshotGasLastCall('bid');
    skip(_AUCTION);
    _seat.settle();
    vm.snapshotGasLastCall('settle');
    swapRouter.swap(_poolKey, _params, PoolSwapTest.TestSettings(false, false), '');
    vm.snapshotGasLastCall('swap seated');
    manager.setOperator(address(_seat), true);
    _seat.claimFees(currency1, manager.balanceOf(address(this), currency1.toId()));
    vm.snapshotGasLastCall('claimFees');
    // one hour of rent plus the claims the unseated swap escrowed
    skip(1 hours);
    _seat.drip();
    vm.snapshotGasLastCall('drip');
  }

  function test_Gas_HookInitcode() external {
    // changes with any edit to the hook or the auction it deploys, and with it the mined hook address
    vm.snapshotValue('StarrHook initcode hash', uint256(keccak256(type(StarrHook).creationCode)));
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
