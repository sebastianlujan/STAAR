// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Script.sol';
import {StdStorage, stdStorage} from 'forge-std/StdStorage.sol';
import {Vm} from 'forge-std/Vm.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {CustomRevert} from '@uniswap/v4-core/src/libraries/CustomRevert.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolModifyLiquidityTest} from '@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolId} from '@uniswap/v4-core/src/types/PoolId.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {FixedBasket} from 'contracts/FixedBasket.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {Deploy} from 'script/Deploy.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';
import {RoundHints} from 'test/utils/RoundHints.sol';

/// @notice The STARR flow on a local anvil fork of Robinhood Chain (4663). `demo()` deploys, seeds the real feeds,
/// grades the basket, swaps at its fee, drips the escrowed manager fee and bids for the seat. Run next with the printed
/// exports: `seat()` seats the bidder and swaps, `rent()` drips one hour of rent, `freeze()` freezes the grade. Forge
/// broadcasts after a run ends, so each run moves anvil's clock at most once, before its first transaction
contract Demo is Deploy {
  using stdStorage for StdStorage;

  /// @notice The swap size, SPY wei
  uint256 internal constant _AMOUNT_IN = 0.01e18;
  /// @notice The demo position's liquidity
  int256 internal constant _LIQUIDITY = 1e14;
  /// @notice Puts a second ready weekday past due from any sample day, Friday included
  uint256 internal constant _FREEZE_ADVANCE = 5 days;
  /// @notice Half the 1-day term; one drip still donates only one 1-hour window of the vested rent
  uint256 internal constant _RENT_ADVANCE = 12 hours;

  StdStorage internal _stdstore;

  /// @notice Deploys the stack, seeds every ready day, pokes, then adds liquidity and swaps at the grade's fee
  function demo() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();
    // The public RPC serves about 10 minutes of state, so the demo seeds a shorter window than the deploy
    _oracleParams.seedDays = SafeCastLib.toUint40(vm.envOr('DEMO_SEED_DAYS', uint256(60)));

    vm.startBroadcast();
    (, address _sender,) = vm.readCallers();
    (StarrRiskOracle _oracle, FixedBasket _basket, StarrHook _hook) =
      _deploy(_p, _oracleParams, _fees, _seatConfig(_minRent));
    console.log('seed window (calendar days) / days sampled', _oracleParams.seedDays, _seed(_oracle, _p));
    _oracle.poke(address(_basket));
    uint24 _fee = _logGrade(_oracle, address(_basket), _hook);
    (PoolSwapTest _swapper, PoolModifyLiquidityTest _liquidity) = _trade(_p, _hook, _sender, _fee);
    _unseated(_p, _oracle, _hook);
    vm.stopBroadcast();

    console.log('--- addresses: paste these exports, then run pnpm demo:seat ---');
    console.log(string.concat('export DEMO_ORACLE=', vm.toString(address(_oracle))));
    console.log(string.concat('export DEMO_BASKET=', vm.toString(address(_basket))));
    console.log(string.concat('export DEMO_HOOK=', vm.toString(address(_hook))));
    console.log(string.concat('export DEMO_SEAT=', vm.toString(address(_hook.SEAT()))));
    console.log(string.concat('export DEMO_POOL_ID=', vm.toString(PoolId.unwrap(_keyOf(_p, _hook).toId()))));
    console.log(string.concat('export DEMO_SWAP_ROUTER=', vm.toString(address(_swapper))));
    console.log(string.concat('export DEMO_LIQUIDITY_ROUTER=', vm.toString(address(_liquidity))));
  }

  /// @notice Run after `demo()` with its exports: ends the auction, seats the bidder at the fee cap and swaps, checking
  /// the manager's claims against the pool's own delta
  function seat() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    StarrHook _hook = StarrHook(vm.envAddress('DEMO_HOOK'));
    IStarrSeatAuction _seat = _hook.SEAT();
    _warp(_seat.AUCTION_DURATION());

    vm.startBroadcast();
    (, address _sender,) = vm.readCallers();
    _seat.settle();
    vm.recordLogs();
    PoolSwapTest(payable(vm.envAddress('DEMO_SWAP_ROUTER')))
      .swap(
        _keyOf(_p, _hook),
        SwapParams(true, -int256(_AMOUNT_IN), TickMath.MIN_SQRT_PRICE + 1),
        PoolSwapTest.TestSettings(false, false),
        ''
      );
    uint256 _earned = IPoolManager(_p.poolManager).balanceOf(_sender, Currency.wrap(_p.currency1).toId());
    // The manager pulls its claims: the seat burns them as its operator and pays it the USDG
    IPoolManager(_p.poolManager).setOperator(address(_seat), true);
    _seat.claimFees(Currency.wrap(_p.currency1), _earned);
    vm.stopBroadcast();

    IStarrSeatAuction.Term memory _term = _seat.term();
    console.log('settle: manager / term end (unix s)', _term.manager, _term.end);
    // The swap sells SPY for USDG, so the fee is on USDG, the unspecified currency
    uint256 _expected = FixedPointMathLib.abs(_poolAmount1(_p.poolManager)) * _seat.MANAGER_FEE_CAP() / 1e6;
    console.log('seated swap: manager fee earned as claims / expected (USDG units)', _earned, _expected);
    vm.assertEq(_earned, _expected, 'manager fee is not abs(unspecified delta) * cap / 1e6');
    vm.assertEq(IPoolManager(_p.poolManager).balanceOf(_sender, Currency.wrap(_p.currency1).toId()), 0, 'claims left');
    console.log('claimFees: claims burned and paid to the manager as USDG');
  }

  /// @notice Run after `seat()` with the same exports: moves half a term ahead and drips one hour of rent to LPs
  function rent() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    IStarrSeatAuction _seat = StarrHook(vm.envAddress('DEMO_HOOK')).SEAT();
    _warp(_RENT_ADVANCE);

    // The auction's USDG is the winning rent; the escrowed claims are ERC-6909, not USDG
    uint256 _held = IERC20(_p.currency1).balanceOf(address(_seat));
    vm.startBroadcast();
    _seat.drip();
    vm.stopBroadcast();
    uint256 _donated = _held - IERC20(_p.currency1).balanceOf(address(_seat));
    console.log('drip 12h into the term, one 1h window: rent held / donated to LPs (USDG units)', _held, _donated);
    vm.assertApproxEqRel(_donated, _held / 24, 0.01e18, 'drip did not donate about one hour of rent');
  }

  /// @notice Run after `rent()` with the same exports: moves time past the sampling lag, pokes the basket frozen,
  /// shows a swap reverting and removes the liquidity
  function freeze() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    StarrHook _hook = StarrHook(vm.envAddress('DEMO_HOOK'));
    StarrRiskOracle _oracle = StarrRiskOracle(address(_hook.RISK_READER()));
    PoolKey memory _key = _keyOf(_p, _hook);
    _warp(_FREEZE_ADVANCE);

    vm.startBroadcast();
    _oracle.poke(_hook.BASKET());
    vm.stopBroadcast();
    (uint8 _notch, bool _frozen) = _oracle.riskOf(_hook.BASKET());
    vm.assertTrue(_frozen, 'basket not frozen');
    console.log(
      string.concat(
        'riskOf: notch ',
        vm.toString(_notch),
        ', frozen by sampling lag: last sampled day was ',
        vm.toString(block.timestamp / 1 days - _oracle.lastDay()),
        ' days ago, more than one ready weekday unsampled'
      )
    );

    // A reverted transaction would abort the broadcast, so the swap runs against the simulated fork state only
    bytes memory _reason;
    try PoolSwapTest(payable(vm.envAddress('DEMO_SWAP_ROUTER')))
      .swap(
        _key,
        SwapParams(true, -int256(_AMOUNT_IN), TickMath.MIN_SQRT_PRICE + 1),
        PoolSwapTest.TestSettings(false, false),
        ''
      ) {}
    catch (bytes memory _r) {
      _reason = _r;
    }
    vm.assertEq(
      _reason,
      abi.encodeWithSelector(
        CustomRevert.WrappedError.selector,
        address(_hook),
        IHooks.beforeSwap.selector,
        abi.encodeWithSelector(IStarrHook.StarrHook_Frozen.selector),
        abi.encodeWithSelector(Hooks.HookCallFailed.selector)
      ),
      'swap did not revert with StarrHook_Frozen'
    );
    console.log('swap reverted: WrappedError(hook, beforeSwap, StarrHook_Frozen(), HookCallFailed())');

    vm.startBroadcast();
    (, address _sender,) = vm.readCallers();
    uint256 _spy = IERC20(_p.currency0).balanceOf(_sender);
    uint256 _usdg = IERC20(_p.currency1).balanceOf(_sender);
    (int24 _lower, int24 _upper) = _range(_p);
    PoolModifyLiquidityTest(payable(vm.envAddress('DEMO_LIQUIDITY_ROUTER')))
      .modifyLiquidity(_key, ModifyLiquidityParams(_lower, _upper, -_LIQUIDITY, 0), '');
    vm.stopBroadcast();
    console.log(
      'liquidity removed while frozen: SPY wei / USDG units back',
      IERC20(_p.currency0).balanceOf(_sender) - _spy,
      IERC20(_p.currency1).balanceOf(_sender) - _usdg
    );
    vm.assertEq(StateLibrary.getLiquidity(IPoolManager(_p.poolManager), _key.toId()), 0, 'liquidity left');
  }

  /// @dev Samples every ready day with hints found on the real feeds and returns how many
  function _seed(StarrRiskOracle _oracle, DeploymentParams memory _p) internal returns (uint256 _days) {
    address[] memory _feeds = new address[](_p.feeds.length + 1);
    _feeds[0] = _p.marketFeed;
    for (uint256 _i; _i < _p.feeds.length; ++_i) {
      _feeds[_i + 1] = _p.feeds[_i];
    }
    uint80[] memory _hints = new uint80[](_feeds.length);
    while (true) {
      uint256 _time;
      try _oracle.nextDay() returns (uint40 _day) {
        _time = _oracle.gridTime(_day);
      } catch {
        return _days;
      }
      for (uint256 _i; _i < _feeds.length; ++_i) {
        _hints[_i] = RoundHints.find(IAggregatorV3(_feeds[_i]), _time, _hints[_i]);
      }
      _oracle.sample(_hints);
      ++_days;
    }
  }

  /// @dev Funds the sender, deploys the v4-core test routers, adds liquidity, swaps and checks the fee charged
  function _trade(
    DeploymentParams memory _p,
    StarrHook _hook,
    address _sender,
    uint24 _fee
  ) internal returns (PoolSwapTest _swapper, PoolModifyLiquidityTest _liquidity) {
    _fund(_p.currency0, _sender, 10e18);
    _fund(_p.currency1, _sender, 10_000e6);
    IPoolManager _pm = IPoolManager(_p.poolManager);
    _swapper = new PoolSwapTest(_pm);
    _liquidity = new PoolModifyLiquidityTest(_pm);
    IERC20(_p.currency0).approve(address(_swapper), type(uint256).max);
    IERC20(_p.currency0).approve(address(_liquidity), type(uint256).max);
    IERC20(_p.currency1).approve(address(_liquidity), type(uint256).max);

    PoolKey memory _key = _keyOf(_p, _hook);
    (int24 _lower, int24 _upper) = _range(_p);
    _liquidity.modifyLiquidity(_key, ModifyLiquidityParams(_lower, _upper, _LIQUIDITY, 0), '');
    _swapper.swap(
      _key,
      SwapParams(true, -int256(_AMOUNT_IN), TickMath.MIN_SQRT_PRICE + 1),
      PoolSwapTest.TestSettings(false, false),
      ''
    );

    // Growth is the fee on the input, per unit of liquidity; the pool's only liquidity is the demo's
    (uint256 _growth0,) = StateLibrary.getFeeGrowthGlobals(_pm, _key.toId());
    uint256 _feePaid = (_growth0 * StateLibrary.getLiquidity(_pm, _key.toId())) >> 128;
    console.log('swap 0.01 SPY: fee charged / expected at feeByNotch (SPY wei)', _feePaid, (_AMOUNT_IN * _fee) / 1e6);
    vm.assertApproxEqAbs(_feePaid, (_AMOUNT_IN * _fee) / 1e6, 2, 'fee charged is not feeByNotch(notch)');
  }

  /// @dev The unseated swap's manager fee was escrowed as the auction's claims; `drip` donates them to the LPs, then
  /// the sender bids its notch's rent floor
  function _unseated(DeploymentParams memory _p, StarrRiskOracle _oracle, StarrHook _hook) internal {
    IStarrSeatAuction _seat = _hook.SEAT();
    IPoolManager _pm = IPoolManager(_p.poolManager);
    PoolId _id = _keyOf(_p, _hook).toId();
    uint256 _claims = _pm.balanceOf(address(_seat), Currency.wrap(_p.currency1).toId());
    (, uint256 _growthBefore) = StateLibrary.getFeeGrowthGlobals(_pm, _id);
    _seat.drip();
    (, uint256 _growthAfter) = StateLibrary.getFeeGrowthGlobals(_pm, _id);
    uint256 _donated = ((_growthAfter - _growthBefore) * StateLibrary.getLiquidity(_pm, _id)) >> 128;
    console.log('unseated swap: manager fee escrowed as claims / donated by drip (USDG units)', _claims, _donated);
    vm.assertApproxEqAbs(_donated, _claims, 1, 'drip did not donate the escrowed claims');

    (uint8 _notch,) = _oracle.riskOf(_hook.BASKET());
    uint256 _floor = _seat.minRent(_notch);
    IERC20(_p.currency1).approve(address(_seat), _floor);
    _seat.bid(_floor);
    console.log('bid: rent floor minRent(notch) (USDG units) / notch', _floor, _notch);
  }

  /// @dev Anvil's clock moves for the broadcast, the local one for the simulation
  function _warp(uint256 _seconds) internal {
    _anvil('evm_increaseTime', string.concat('[', vm.toString(_seconds), ']'));
    _anvil('evm_mine', '[]');
    vm.warp(block.timestamp + _seconds);
  }

  /// @dev The swap's currency1 delta before the hook delta, from the PoolManager's Swap event
  function _poolAmount1(address _pm) internal view returns (int256 _amount1) {
    Vm.Log[] memory _logs = vm.getRecordedLogs();
    for (uint256 _i; _i < _logs.length; ++_i) {
      if (_logs[_i].emitter == _pm && _logs[_i].topics[0] == IPoolManager.Swap.selector) {
        (, int128 _raw1) = abi.decode(_logs[_i].data, (int128, int128));
        return _raw1;
      }
    }
    revert('no Swap event');
  }

  /// @dev `deal` only reaches the local simulation, so the balance slot is written on anvil too
  function _fund(address _token, address _who, uint256 _amount) internal {
    bytes32 _slot = bytes32(_stdstore.target(_token).sig(IERC20.balanceOf.selector).with_key(_who).find());
    vm.store(_token, _slot, bytes32(_amount));
    _anvil(
      'anvil_setStorageAt',
      string.concat('["', vm.toString(_token), '","', vm.toString(_slot), '","', vm.toString(bytes32(_amount)), '"]')
    );
  }

  /// @dev `vm.rpc` returns a non-bytes result as a bare word, which fails its `bytes` decoding, so the result is dropped
  function _anvil(string memory _method, string memory _params) internal {
    (bool _ok,) = address(vm).call(abi.encodeWithSignature('rpc(string,string)', _method, _params));
    vm.assertTrue(_ok, _method);
  }

  function _logGrade(StarrRiskOracle _oracle, address _basket, StarrHook _hook) internal view returns (uint24 _fee) {
    (uint8 _notch, bool _frozen) = _oracle.riskOf(_basket);
    vm.assertFalse(_frozen, 'basket frozen: stale feed, paused token or weekend gap');
    (uint256 _sigma, int256 _beta) = _oracle.basketSigma(_basket);
    _fee = _hook.feeByNotch(_notch);
    string[12] memory _grades = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-'];
    console.log(
      string.concat(
        'grade ',
        _grades[_notch],
        ' (notch ',
        vm.toString(_notch),
        '), basket sigma ',
        vm.toString(_sigma / 1e14),
        ' bps, beta ',
        vm.toString(_beta),
        ' (1e18 = 1.0), fee ',
        vm.toString(_fee),
        ' pips'
      )
    );
  }

  /// @dev The fork's market feed never moves, so both runs derive the range from the pool's initial price
  function _range(DeploymentParams memory _p) internal view returns (int24 _lower, int24 _upper) {
    int24 _tick = TickMath.getTickAtSqrtPrice(_initialSqrtPrice(_p));
    int24 _center = _tick - (_tick % _p.tickSpacing);
    return (_center - 10 * _p.tickSpacing, _center + 10 * _p.tickSpacing);
  }

  function _keyOf(DeploymentParams memory _p, StarrHook _hook) internal pure returns (PoolKey memory _key) {
    return PoolKey(
      Currency.wrap(_p.currency0),
      Currency.wrap(_p.currency1),
      LPFeeLibrary.DYNAMIC_FEE_FLAG,
      _p.tickSpacing,
      IHooks(address(_hook))
    );
  }
}
