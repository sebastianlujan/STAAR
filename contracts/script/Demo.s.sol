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
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolModifyLiquidityTest} from '@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolId} from '@uniswap/v4-core/src/types/PoolId.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {IBasket} from 'interfaces/external/IBasket.sol';
import {NavLib} from 'libraries/NavLib.sol';
import {Deploy} from 'script/Deploy.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';

/// @notice The STARR flow on a local anvil fork of Robinhood Chain (4663, or 466399 for the reviewers' fork).
/// `demo()` deploys and launches the Tech basket at its NAV, seeds the real feeds, grades the basket, mints shares from
/// the legs, swaps BASKET/USDG at its fee, bids for the seat (skip with `DEMO_BID=false`), launches the other demo
/// baskets with liquidity and free seats and funds the faucet. Run next with the printed exports: `seat()` seats the
/// bidder, swaps and claims the fee, `rent()` drips half a term of rent, `freeze()` freezes the grade. Forge broadcasts
/// after a run ends, so each run moves anvil's clock at most once, before its first transaction
contract Demo is Deploy {
  using stdStorage for StdStorage;

  /// @notice The swap size, basket wei
  uint256 internal constant _AMOUNT_IN = 0.01e18;
  /// @notice The basket shares the demo mints from its legs
  uint256 internal constant _SHARES = 1e18;
  /// @notice Anvil account #9, the fork faucet's sender
  address internal constant _FAUCET = 0xa0Ee7A142d267C1f36714E4a8F75612F20a79720;
  /// @notice The demo position's liquidity
  int256 internal constant _LIQUIDITY = 1e14;
  /// @notice Puts a second ready weekday past due from any sample day, Friday included
  uint256 internal constant _FREEZE_ADVANCE = 5 days;
  /// @notice Half the 1-day term; the drip donates the rent vested since the last payout, about half of it
  uint256 internal constant _RENT_ADVANCE = 12 hours;

  StdStorage internal _stdstore;

  /// @notice A demo basket besides Tech, launched with a free seat
  /// @param name The basket's name
  /// @param symbol The basket's symbol
  /// @param legs The leg tokens, each a Tech leg or a listed asset
  /// @param units The units of each leg per share, WAD
  struct DemoBasket {
    string name;
    string symbol;
    address[] legs;
    uint256[] units;
  }

  /// @notice The demo baskets besides Tech
  DemoBasket[] internal _demoBaskets;

  /// @notice Adds the demo baskets. Units are round amounts for a NAV of about 100-1000 USDG at the feeds' prices on
  /// 2 Dec 2026; see ops/fork/README.md
  function setUp() public virtual override {
    super.setUp();
    DemoBasket storage _b = _demoBaskets.push();
    (_b.name, _b.symbol) = ('STARR Megacaps Basket', 'MEGA');
    _b.legs = [
      0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9, // AAPL
      0xe93237C50D904957Cf27E7B1133b510C669c2e74, // MSFT
      0x12f190a9F9d7D37a250758b26824B97CE941bF54, // AMZN
      0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3, // GOOGL
      0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35 // META
    ];
    _b.units = [uint256(0.4e18), 0.4e18, 0.4e18, 0.4e18, 0.4e18];
    _b = _demoBaskets.push();
    (_b.name, _b.symbol) = ('STARR Chips Basket', 'CHIPS');
    _b.legs = [
      0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC, // NVDA, a Tech leg
      0x86923f96303D656E4aa86D9d42D1e57ad2023fdC, // AMD
      0x58FfE4a942d3885bAa22D7520691F611EF09e7AA, // TSM
      0x47F93d52cBeC7C6D2CfC080e154002370a60dAEA, // ASML
      0xfF080c8ce2E5feadaCa0Da81314Ae59D232d4afD // MU
    ];
    _b.units = [uint256(0.2e18), 0.2e18, 0.2e18, 0.2e18, 0.2e18];
    _b = _demoBaskets.push();
    (_b.name, _b.symbol) = ('STARR Ballast Basket', 'BALLAST');
    _b.legs = [
      0x92FD66527192E3e61d4DDd13322Aa222DE86F9B5, // SGOV
      0x411eFb0E7f985935DAec3D4C3ebaEa0d0AD7D89f // SLV
    ];
    _b.units = [uint256(2e18), 5e18];
    _b = _demoBaskets.push();
    (_b.name, _b.symbol) = ('STARR Moonshots Basket', 'MOONSHOT');
    _b.legs = [
      0x558378E000D634A36593E338eBacdd6207640EfE, // IONQ
      0x284358abc07F9359f19f4b5b4aC91901Be2597Ba, // RGTI
      0x3b14C39E89D60D627b42a1A4CA45b5bb45Fc12e2, // RKLB
      0xec262a75e413fAfD0dF80480274532C79D42da09, // MSTR
      0x6330D8C3178a418788dF01a47479c0ce7CCF450b // COIN
    ];
    _b.units = [uint256(1e18), 1e18, 1e18, 1e18, 1e18];
    _b = _demoBaskets.push();
    (_b.name, _b.symbol) = ('STARR Defensive Basket', 'DEFN');
    // SGOV is about 83% of NAV, which keeps the basket's volatility in the A band
    _b.legs = [
      0x92FD66527192E3e61d4DDd13322Aa222DE86F9B5, // SGOV
      0xe93237C50D904957Cf27E7B1133b510C669c2e74, // MSFT
      0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9 // AAPL
    ];
    _b.units = [uint256(8e18), 0.2e18, 0.2e18];
    _b = _demoBaskets.push();
    (_b.name, _b.symbol) = ('STARR High Beta Basket', 'HBETA');
    // About a third of NAV each, so the basket grades in the D band
    _b.legs = [
      0xec262a75e413fAfD0dF80480274532C79D42da09, // MSTR
      0x6330D8C3178a418788dF01a47479c0ce7CCF450b, // COIN
      0x284358abc07F9359f19f4b5b4aC91901Be2597Ba // RGTI
    ];
    _b.units = [uint256(1e18), 1e18, 8e18];
  }

  /// @notice Deploys the stack, seeds every ready day, pokes, mints shares, adds liquidity, swaps at the grade's fee,
  /// bids, launches the other demo baskets and funds the faucet
  function demo() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();
    // The public RPC serves about 10 minutes of state, so the demo seeds a shorter window than the deploy
    _oracleParams.seedDays = SafeCastLib.toUint40(vm.envOr('DEMO_SEED_DAYS', uint256(60)));
    // Seeding 35 feeds takes over 15 minutes on a flaky archive RPC, so the demo registers only the demo baskets'
    // legs unless asked for the full registry; the deploy itself always registers every listed asset
    if (!vm.envOr('DEMO_FULL_REGISTRY', false)) _keepDemoLegs(_p);

    vm.startBroadcast();
    (, address _sender,) = vm.readCallers();
    Deployment memory _d = _deploy(_p, _oracleParams, _fees, _seatConfig(_minRent));
    console.log('seed window (calendar days) / days sampled', _oracleParams.seedDays, _seed(_d.oracle, _p));
    _d.oracle.poke(address(_d.basket));
    uint24 _fee = _logGrade(_d.oracle, address(_d.basket), _d.hook);
    (PoolSwapTest _swapper, PoolModifyLiquidityTest _liquidity) = _trade(_p, _d, _sender, _fee);
    if (vm.envOr('DEMO_BID', true)) _unseated(_p, _d.oracle, _d.hook, address(_d.basket));
    address[] memory _others = new address[](_demoBaskets.length);
    for (uint256 _i; _i < _others.length; ++_i) {
      _others[_i] = _launch(_p, _d, _sender, _liquidity, _demoBaskets[_i]);
    }
    _fundFaucet(_p);
    vm.stopBroadcast();

    // fork:up reads these lines into config.json, Tech first
    _logBasket(_d.hook, address(_d.basket));
    for (uint256 _i; _i < _others.length; ++_i) {
      _logBasket(_d.hook, _others[_i]);
    }
    console.log('--- addresses: paste these exports, then run pnpm demo:seat ---');
    console.log(string.concat('export DEMO_FACTORY=', vm.toString(address(_d.factory))));
    console.log(string.concat('export DEMO_BASKET=', vm.toString(address(_d.basket))));
    console.log(string.concat('export DEMO_HOOK=', vm.toString(address(_d.hook))));
    console.log(string.concat('export DEMO_SEAT=', vm.toString(address(_d.hook.SEATS()))));
    console.log(string.concat('export DEMO_ORACLE=', vm.toString(address(_d.oracle))));
    console.log(
      string.concat('export DEMO_POOL_ID=', vm.toString(PoolId.unwrap(_d.hook.poolKeyOf(address(_d.basket)).toId())))
    );
    console.log(string.concat('export DEMO_SWAP_ROUTER=', vm.toString(address(_swapper))));
    console.log(string.concat('export DEMO_LIQUIDITY_ROUTER=', vm.toString(address(_liquidity))));
  }

  /// @notice Run after `demo()` with its exports: ends the auction, seats the bidder and swaps, checking that LPs earn
  /// no fee and the manager earns the grade fee as claims against the pool's own delta, then claims it as USDG
  function seat() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    StarrHook _hook = StarrHook(vm.envAddress('DEMO_HOOK'));
    IStarrSeatAuction _seat = _hook.SEATS();
    IPoolManager _pm = IPoolManager(_p.poolManager);
    PoolKey memory _key = _hook.poolKeyOf(vm.envAddress('DEMO_BASKET'));
    Currency _usdg = Currency.wrap(_p.quote);
    _warp(_seat.AUCTION_DURATION());
    (uint256 _growthBefore,) = StateLibrary.getFeeGrowthGlobals(_pm, _key.toId());

    vm.startBroadcast();
    (, address _sender,) = vm.readCallers();
    _seat.settle(vm.envAddress('DEMO_BASKET'));
    // The chain mines the swap after the settle, so its accrual pays out rent; a later second sizes its gas for that
    vm.warp(block.timestamp + 1);
    vm.recordLogs();
    PoolSwapTest(payable(vm.envAddress('DEMO_SWAP_ROUTER')))
      .swap(
        _key,
        SwapParams(true, -int256(_AMOUNT_IN), TickMath.MIN_SQRT_PRICE + 1),
        PoolSwapTest.TestSettings(false, false),
        ''
      );
    uint256 _earned = _pm.balanceOf(_sender, _usdg.toId());
    // The manager pulls its claims: the seat burns them as its operator and pays it the USDG
    _pm.setOperator(address(_seat), true);
    _seat.claimFees(_usdg, _earned);
    vm.stopBroadcast();

    console.log(
      'settle: manager / term end (unix s)',
      _seat.manager(vm.envAddress('DEMO_BASKET')),
      _seat.term(vm.envAddress('DEMO_BASKET')).end
    );
    (uint256 _growthAfter,) = StateLibrary.getFeeGrowthGlobals(_pm, _key.toId());
    vm.assertEq(_growthAfter, _growthBefore, 'LPs earned a fee while seated');
    // The swap sells the basket for USDG, so the fee is on USDG, the unspecified currency
    (uint8 _notch,) = _hook.RISK_READER().riskOf(vm.envAddress('DEMO_BASKET'));
    uint256 _expected = FixedPointMathLib.abs(_poolAmount1(_p.poolManager)) * _hook.feeByNotch(_notch) / 1e6;
    console.log('seated swap: grade fee earned as claims / expected (USDG units)', _earned, _expected);
    vm.assertEq(_earned, _expected, 'manager fee is not abs(unspecified delta) * feeByNotch(notch) / 1e6');
    vm.assertEq(_pm.balanceOf(_sender, _usdg.toId()), 0, 'claims left after claimFees');
    console.log('claimFees: claims burned and paid to the manager as USDG');
  }

  /// @notice Run after `seat()` with the same exports: moves half a term ahead and drips the rent vested since the
  /// seated swap, about half the rent, to LPs
  function rent() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    StarrHook _hook = StarrHook(vm.envAddress('DEMO_HOOK'));
    IStarrSeatAuction _seat = _hook.SEATS();
    _warp(_RENT_ADVANCE);

    // The auction's USDG is the winning rent
    uint256 _held = IERC20(_p.quote).balanceOf(address(_seat));
    vm.startBroadcast();
    _seat.drip(vm.envAddress('DEMO_BASKET'));
    vm.stopBroadcast();
    uint256 _donated = _held - IERC20(_p.quote).balanceOf(address(_seat));
    console.log('drip 12h into the term: rent held / paid out, donated plus tip (USDG units)', _held, _donated);
    vm.assertApproxEqRel(_donated, _held / 2, 0.01e18, 'drip did not pay out about half the rent');
  }

  /// @notice Run after `rent()` with the same exports: moves time past the sampling lag, pokes the basket frozen,
  /// shows a swap reverting and removes the liquidity
  function freeze() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    StarrHook _hook = StarrHook(vm.envAddress('DEMO_HOOK'));
    StarrRiskOracle _oracle = StarrRiskOracle(address(_hook.RISK_READER()));
    PoolKey memory _key = _hook.poolKeyOf(vm.envAddress('DEMO_BASKET'));
    _warp(_FREEZE_ADVANCE);

    vm.startBroadcast();
    _oracle.poke(vm.envAddress('DEMO_BASKET'));
    vm.stopBroadcast();
    (uint8 _notch, bool _frozen) = _oracle.riskOf(vm.envAddress('DEMO_BASKET'));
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
    uint256 _shares = IERC20(vm.envAddress('DEMO_BASKET')).balanceOf(_sender);
    uint256 _usdg = IERC20(_p.quote).balanceOf(_sender);
    (int24 _lower, int24 _upper) = _range(_p, _oracle, vm.envAddress('DEMO_BASKET'));
    PoolModifyLiquidityTest(payable(vm.envAddress('DEMO_LIQUIDITY_ROUTER')))
      .modifyLiquidity(_key, ModifyLiquidityParams(_lower, _upper, -_LIQUIDITY, 0), '');
    vm.stopBroadcast();
    console.log(
      'liquidity removed while frozen: basket wei / USDG units back',
      IERC20(vm.envAddress('DEMO_BASKET')).balanceOf(_sender) - _shares,
      IERC20(_p.quote).balanceOf(_sender) - _usdg
    );
    vm.assertEq(StateLibrary.getLiquidity(IPoolManager(_p.poolManager), _key.toId()), 0, 'liquidity left');
  }

  /// @dev Funds the sender, mints shares from the legs, deploys the v4-core test routers, adds liquidity, swaps and
  ///      checks the fee charged
  function _trade(
    DeploymentParams memory _p,
    Deployment memory _d,
    address _sender,
    uint24 _fee
  ) internal returns (PoolSwapTest _swapper, PoolModifyLiquidityTest _liquidity) {
    for (uint256 _i; _i < _p.tokens.length; ++_i) {
      _fund(_p.tokens[_i], _sender, FixedPointMathLib.mulDivUp(_SHARES, _p.basketUnits[_i], 1e18));
      IERC20(_p.tokens[_i]).approve(address(_d.basket), type(uint256).max);
    }
    _d.basket.mint(_SHARES, _sender);
    _fund(_p.quote, _sender, 10_000e6);
    IPoolManager _pm = IPoolManager(_p.poolManager);
    _swapper = new PoolSwapTest(_pm);
    _liquidity = new PoolModifyLiquidityTest(_pm);
    _d.basket.approve(address(_swapper), type(uint256).max);
    _d.basket.approve(address(_liquidity), type(uint256).max);
    IERC20(_p.quote).approve(address(_liquidity), type(uint256).max);

    PoolKey memory _key = _d.hook.poolKeyOf(address(_d.basket));
    (int24 _lower, int24 _upper) = _range(_p, _d.oracle, address(_d.basket));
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
    console.log(
      'swap 0.01 TECH: fee charged / expected at feeByNotch (basket wei)', _feePaid, (_AMOUNT_IN * _fee) / 1e6
    );
    vm.assertApproxEqAbs(_feePaid, (_AMOUNT_IN * _fee) / 1e6, 2, 'fee charged is not feeByNotch(notch)');
  }

  /// @dev Creates a demo basket, initializes its pool at NAV, pokes it, mints shares from the legs and adds the same
  ///      liquidity as Tech, so its pool is tradable; its seat stays free. Tech's `_trade` already funded and approved
  ///      the USDG
  function _launch(
    DeploymentParams memory _p,
    Deployment memory _d,
    address _sender,
    PoolModifyLiquidityTest _liquidity,
    DemoBasket storage _b
  ) internal returns (address _basket) {
    _basket = _create(_d.factory, _p.quote, _b);
    PoolKey memory _key = _d.hook.poolKeyOf(_basket);
    IPoolManager(_p.poolManager).initialize(_key, _navSqrtPrice(_d.oracle, _basket, _p.quote));
    _d.oracle.poke(_basket);
    _logGrade(_d.oracle, _basket, _d.hook);
    for (uint256 _i; _i < _b.legs.length; ++_i) {
      _fund(_b.legs[_i], _sender, FixedPointMathLib.mulDivUp(_SHARES, _b.units[_i], 1e18));
      IERC20(_b.legs[_i]).approve(_basket, type(uint256).max);
    }
    StarrBasketVault(_basket).mint(_SHARES, _sender);
    StarrBasketVault(_basket).approve(address(_liquidity), type(uint256).max);
    (int24 _lower, int24 _upper) = _range(_p, _d.oracle, _basket);
    _liquidity.modifyLiquidity(_key, ModifyLiquidityParams(_lower, _upper, _LIQUIDITY, 0), '');
  }

  /// @dev Creates the basket at an address mined below the quote
  function _create(StarrBasketFactory _factory, address _quote, DemoBasket storage _b) internal returns (address) {
    (string memory _name, string memory _symbol, address[] memory _legs, uint256[] memory _units) =
      (_b.name, _b.symbol, _b.legs, _b.units);
    bytes32 _salt = _basketSalt(_factory, _name, _symbol, _legs, _units, _quote);
    return _factory.createBasket(_name, _symbol, _legs, _units, _salt, address(0));
  }

  /// @dev Keeps only the listed assets a demo basket uses, so the seed reads 19 asset feeds instead of 34
  function _keepDemoLegs(DeploymentParams memory _p) internal view {
    uint256 _n;
    for (uint256 _i; _i < _p.listedTokens.length; ++_i) {
      if (!_isDemoLeg(_p.listedTokens[_i])) continue;
      (_p.listedTokens[_n], _p.listedFeeds[_n], _p.listedDdExempt[_n]) =
      (_p.listedTokens[_i], _p.listedFeeds[_i], _p.listedDdExempt[_i]);
      ++_n;
    }
    (address[] memory _tokens, address[] memory _feeds, bool[] memory _ddExempt) =
      (_p.listedTokens, _p.listedFeeds, _p.listedDdExempt);
    // Truncates the arrays in place to the kept prefix
    assembly ('memory-safe') {
      mstore(_tokens, _n)
      mstore(_feeds, _n)
      mstore(_ddExempt, _n)
    }
  }

  function _isDemoLeg(address _token) internal view returns (bool) {
    for (uint256 _i; _i < _demoBaskets.length; ++_i) {
      for (uint256 _j; _j < _demoBaskets[_i].legs.length; ++_j) {
        if (_demoBaskets[_i].legs[_j] == _token) return true;
      }
    }
    return false;
  }

  /// @dev One `basket <symbol> <vault> pool <poolId>` line per basket
  function _logBasket(StarrHook _hook, address _basket) internal view {
    console.log(
      string.concat(
        'basket ',
        IERC20(_basket).symbol(),
        ' ',
        vm.toString(_basket),
        ' pool ',
        vm.toString(PoolId.unwrap(_hook.poolKeyOf(_basket).toId()))
      )
    );
  }

  /// @dev Gives the fork faucet's sender USDG and each registered leg to hand out
  function _fundFaucet(DeploymentParams memory _p) internal {
    _fund(_p.quote, _FAUCET, 1_000_000e6);
    for (uint256 _i; _i < _p.tokens.length; ++_i) {
      _fund(_p.tokens[_i], _FAUCET, 1000e18);
    }
    for (uint256 _i; _i < _p.listedTokens.length; ++_i) {
      _fund(_p.listedTokens[_i], _FAUCET, 1000e18);
    }
    console.log('faucet funded: USDG units / wei of each leg', 1_000_000e6, 1000e18);
  }

  /// @dev The unseated swap paid its fee to the LPs; the sender now bids its notch's rent floor for the fee stream
  function _unseated(DeploymentParams memory _p, StarrRiskOracle _oracle, StarrHook _hook, address _basket) internal {
    IStarrSeatAuction _seat = _hook.SEATS();
    (uint8 _notch,) = _oracle.riskOf(_basket);
    uint256 _floor = FixedPointMathLib.max(_seat.minRent(_notch), _seat.lvrRent(_basket));
    IERC20(_p.quote).approve(address(_seat), _floor);
    _seat.bid(_basket, _floor);
    console.log('bid: rent floor max(minRent(notch), lvrRent) (USDG units) / notch', _floor, _notch);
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

  /// @dev The fork's feeds never move, so every run derives the same range from the basket's NAV, the pool's
  ///      initial price. It sums the legs like `NavLib.nav` without its age check, since `freeze()` reads the
  ///      feeds days past the fork block, when `NavLib.nav` reverts with `StarrHook_InvalidFeed`
  function _range(
    DeploymentParams memory _p,
    IRiskSampler _oracle,
    address _basket
  ) internal view returns (int24 _lower, int24 _upper) {
    (address[] memory _tokens, uint256[] memory _units) = IBasket(_basket).legs();
    uint256 _nav;
    for (uint256 _i; _i < _tokens.length; ++_i) {
      IAggregatorV3 _feed = IAggregatorV3(_oracle.feedOf(_tokens[_i]));
      (, int256 _answer,,,) = _feed.latestRoundData();
      _nav += FixedPointMathLib.mulDiv(_units[_i], SafeCastLib.toUint256(_answer), 10 ** _feed.decimals());
    }
    int24 _tick = TickMath.getTickAtSqrtPrice(NavLib.sqrtPriceX96(_nav, 18, 18, IERC20(_p.quote).decimals()));
    int24 _center = _tick - (_tick % _p.tickSpacing);
    return (_center - 10 * _p.tickSpacing, _center + 10 * _p.tickSpacing);
  }
}
