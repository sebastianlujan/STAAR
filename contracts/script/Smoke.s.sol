// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Script.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {IV4Quoter} from '@uniswap/v4-periphery/src/interfaces/IV4Quoter.sol';
import {IV4Router} from '@uniswap/v4-periphery/src/interfaces/IV4Router.sol';
import {Actions} from '@uniswap/v4-periphery/src/libraries/Actions.sol';
import {LiquidityAmounts} from '@uniswap/v4-periphery/src/libraries/LiquidityAmounts.sol';
import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IFaucetToken} from 'interfaces/IFaucetToken.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {IPermit2} from 'interfaces/external/IPermit2.sol';
import {IPositionManager} from 'interfaces/external/IPositionManager.sol';
import {Demo} from 'script/Demo.s.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';

/// @notice The deployed UniversalRouter's entry point
interface IUniversalRouter {
  /// @notice Runs `_commands` with one input each
  /// @param _commands One byte per command
  /// @param _inputs The commands' inputs
  /// @param _deadline The latest timestamp the call may run at
  function execute(bytes calldata _commands, bytes[] calldata _inputs, uint256 _deadline) external payable;
}

/// @notice Proves every user flow against the real Uniswap periphery on a fork that `Demo.demo()` deployed, from a fresh
/// account that signs its own transactions: mint, quote with the V4Quoter, swap both ways through the UniversalRouter
/// with Permit2, add and remove liquidity through the PositionManager, redeem and bid. Run it with the demo's exports.
/// `smoke()` never moves time, so it is safe on the shared fork, where its bid is only simulated so the seat stays free.
/// With `SMOKE_FULL=true`, on a private fork only, the bid is sent; then `seated()` settles, swaps seated and claims the
/// fee, and `rent()` drips. Forge broadcasts after a run ends, so each time move needs its own run.
/// On Robinhood Chain testnet (46630), after `Testnet.seed()` with the same exports, the broadcaster is the account
/// unless `SMOKE_KEY` is set, it funds itself from the faucets, the bid is only simulated and nothing moves time
contract Smoke is Demo {
  /// @notice The fresh account and the pool it trades
  /// @param key The account's private key, zero when the broadcaster signs
  /// @param user The account
  /// @param basket The basket vault, the pool's currency0
  /// @param usdg The quote token, the pool's currency1
  /// @param pm The PoolManager
  /// @param hook The STARR hook
  /// @param pool The basket's pool key
  /// @param fee The grade fee, pips
  /// @param p The chain's parameters: its periphery, tick spacing and quote
  struct Ctx {
    uint256 key;
    address user;
    address basket;
    address usdg;
    IPoolManager pm;
    StarrHook hook;
    PoolKey pool;
    uint24 fee;
    DeploymentParams p;
  }

  /// @notice The UniversalRouter's V4_SWAP command
  bytes1 internal constant _V4_SWAP = 0x10;
  /// @notice USDG units the account starts with
  uint256 internal constant _USDG_FUNDS = 10_000e6;
  /// @notice USDG units swapped for the basket
  uint128 internal constant _USDG_IN = 10e6;
  /// @notice The most basket wei the position takes; it is the binding side, so USDG is capped loosely
  uint128 internal constant _LP_BASKET = 0.5e18;
  /// @notice The most USDG units the position takes
  uint128 internal constant _LP_USDG = 5000e6;

  /// @notice Mints, quotes and swaps both ways, adds and removes liquidity, redeems and bids, asserting each output
  function smoke() external {
    Ctx memory _c = _ctx();
    if (block.chainid != _TESTNET) {
      _anvil(
        'anvil_setBalance',
        string.concat('["', vm.toString(_c.user), '","', vm.toString(bytes32(uint256(1 ether))), '"]')
      );
      vm.deal(_c.user, 1 ether);
    }
    _start(_c);
    _give(_c, _c.usdg, _USDG_FUNDS);
    vm.stopBroadcast();
    console.log('smoke account', _c.user);

    uint256[] memory _paid = _mint(_c, _SHARES);
    (uint256 _tokenId, uint128 _poolLiquidity) = _addLiquidity(_c);

    uint256 _growth = _feeGrowth(_c, false);
    uint256 _bought = _swap(_c, false, _USDG_IN);
    _assertLpFee(_c, false, _growth, _USDG_IN);
    _growth = _feeGrowth(_c, true);
    uint256 _back = _swap(_c, true, SafeCastLib.toUint128(_bought));
    _assertLpFee(_c, true, _growth, _bought);
    vm.assertLe(_back, _USDG_IN, 'round trip returned more USDG than went in');

    _removeLiquidity(_c, _tokenId, _poolLiquidity);
    _redeem(_c, _paid);
    // A sent bid needs `seated()` to move time, which 46630 cannot
    _bid(_c, block.chainid != _TESTNET && vm.envOr('SMOKE_FULL', false));
    console.log('smoke: every flow passed');
  }

  /// @notice After `smoke()` with `SMOKE_FULL=true`: ends the auction, seats the smoke account, swaps through the router
  /// and claims the grade fee, checking that LPs earn nothing while seated
  function seated() external {
    vm.assertTrue(vm.envOr('SMOKE_FULL', false), 'seated() moves time: private forks only, set SMOKE_FULL=true');
    vm.assertNotEq(block.chainid, _TESTNET, 'seated() moves time: not on 46630');
    Ctx memory _c = _ctx();
    IStarrSeatAuction _seat = _c.hook.SEATS();
    _warp(_seat.AUCTION_DURATION());
    _mint(_c, _AMOUNT_IN);

    _start(_c);
    _seat.settle(_c.basket);
    vm.stopBroadcast();
    vm.assertEq(_seat.manager(_c.basket), _c.user, 'settle did not seat the smoke account');

    uint256 _growth = _feeGrowth(_c, true);
    // The chain mines the swap after the settle, so its accrual pays out rent; a later second sizes its gas for that
    vm.warp(block.timestamp + 1);
    vm.recordLogs();
    _swap(_c, true, SafeCastLib.toUint128(_AMOUNT_IN));
    vm.assertEq(_feeGrowth(_c, true), _growth, 'LPs earned a fee while seated');
    uint256 _id = uint256(uint160(_c.usdg));
    uint256 _earned = _c.pm.balanceOf(_c.user, _id);
    // The swap sells the basket for USDG, so the fee is on USDG, the unspecified currency
    uint256 _expected = FixedPointMathLib.abs(_poolAmount1(address(_c.pm))) * _c.fee / 1e6;
    console.log('seated swap: grade fee earned as claims / expected (USDG units)', _earned, _expected);
    vm.assertEq(_earned, _expected, 'manager fee is not abs(unspecified delta) * feeByNotch(notch) / 1e6');

    uint256 _before = IERC20(_c.usdg).balanceOf(_c.user);
    _start(_c);
    _c.pm.setOperator(address(_seat), true);
    _seat.claimFees(Currency.wrap(_c.usdg), _earned);
    vm.stopBroadcast();
    vm.assertEq(_c.pm.balanceOf(_c.user, _id), 0, 'claims left after claimFees');
    vm.assertEq(IERC20(_c.usdg).balanceOf(_c.user) - _before, _earned, 'claimFees did not pay the claims as USDG');
    console.log('claimFees: claims burned and paid as USDG');
  }

  /// @dev The demo's exports, and the account `SMOKE_KEY` or one derived from the basket, so every run on one
  ///      deployment signs as the same account. On 46630 a derived key would be public, so the broadcaster signs
  ///      unless `SMOKE_KEY` is set, and it reads mainnet's PoolManager, periphery and tick spacing, which 46630
  ///      shares; the quote is always the hook's
  function _ctx() internal view returns (Ctx memory _c) {
    _c.basket = vm.envAddress('DEMO_BASKET');
    _c.hook = StarrHook(vm.envAddress('DEMO_HOOK'));
    bool _testnet = block.chainid == _TESTNET;
    _c.key = vm.envOr('SMOKE_KEY', _testnet ? 0 : uint256(keccak256(abi.encode('starr.smoke', _c.basket))));
    if (_c.key == 0) (, _c.user,) = vm.readCallers();
    else _c.user = vm.addr(_c.key);
    _c.usdg = Currency.unwrap(_c.hook.QUOTE());
    _c.p = _deploymentParams[_testnet ? _MAINNET : block.chainid];
    _c.p.quote = _c.usdg;
    _c.pm = IPoolManager(_c.p.poolManager);
    _c.pool = _c.hook.poolKeyOf(_c.basket);
    (uint8 _notch,) = _c.hook.RISK_READER().riskOf(_c.basket);
    _c.fee = _c.hook.feeByNotch(_notch);
  }

  /// @dev Funds the legs and mints, checking each leg pulled `ceil(shares * units / 1e18)`
  function _mint(Ctx memory _c, uint256 _shares) internal returns (uint256[] memory _paid) {
    (address[] memory _legs, uint256[] memory _units) = StarrBasketVault(_c.basket).legs();
    uint256 _before = IERC20(_c.basket).balanceOf(_c.user);
    _start(_c);
    for (uint256 _i; _i < _legs.length; ++_i) {
      uint256 _need = FixedPointMathLib.mulDivUp(_shares, _units[_i], 1e18);
      _give(_c, _legs[_i], _need);
      IERC20(_legs[_i]).approve(_c.basket, _need);
    }
    _paid = StarrBasketVault(_c.basket).mint(_shares, _c.user);
    vm.stopBroadcast();
    for (uint256 _i; _i < _legs.length; ++_i) {
      vm.assertEq(_paid[_i], FixedPointMathLib.mulDivUp(_shares, _units[_i], 1e18), 'mint did not pull ceil');
    }
    vm.assertEq(IERC20(_c.basket).balanceOf(_c.user) - _before, _shares, 'mint did not credit the shares');
    console.log('mint: shares (basket wei)', _shares);
  }

  /// @dev Mints a position over the demo's range through the PositionManager, paying with Permit2
  function _addLiquidity(Ctx memory _c) internal returns (uint256 _tokenId, uint128 _poolLiquidity) {
    (int24 _lower, int24 _upper) = _range(_c.p, IRiskSampler(address(_c.hook.RISK_READER())), _c.basket);
    (uint160 _sqrtPrice,,,) = StateLibrary.getSlot0(_c.pm, _c.pool.toId());
    uint128 _liquidity = LiquidityAmounts.getLiquidityForAmounts(
      _sqrtPrice, TickMath.getSqrtPriceAtTick(_lower), TickMath.getSqrtPriceAtTick(_upper), _LP_BASKET, _LP_USDG
    );
    _poolLiquidity = StateLibrary.getLiquidity(_c.pm, _c.pool.toId());
    _tokenId = IPositionManager(_c.p.positionManager).nextTokenId();
    bytes[] memory _params = new bytes[](2);
    _params[0] = abi.encode(_c.pool, _lower, _upper, uint256(_liquidity), _LP_BASKET, _LP_USDG, _c.user, '');
    _params[1] = abi.encode(_c.pool.currency0, _c.pool.currency1);

    _start(_c);
    // The basket reports an infinite Permit2 allowance, so only USDG needs this approval
    IERC20(_c.usdg).approve(_c.p.permit2, type(uint256).max);
    IPermit2(_c.p.permit2).approve(_c.basket, _c.p.positionManager, _LP_BASKET, _deadline());
    IPermit2(_c.p.permit2).approve(_c.usdg, _c.p.positionManager, _LP_USDG, _deadline());
    IPositionManager(_c.p.positionManager)
      .modifyLiquidities(
        abi.encode(abi.encodePacked(uint8(Actions.MINT_POSITION), uint8(Actions.SETTLE_PAIR)), _params), _deadline()
      );
    vm.stopBroadcast();

    vm.assertEq(IPositionManager(_c.p.positionManager).ownerOf(_tokenId), _c.user, 'position not minted to the account');
    vm.assertEq(IPositionManager(_c.p.positionManager).getPositionLiquidity(_tokenId), _liquidity, 'position liquidity');
    vm.assertEq(
      StateLibrary.getLiquidity(_c.pm, _c.pool.toId()), _poolLiquidity + _liquidity, 'pool liquidity not added'
    );
    console.log('add liquidity: token id / liquidity', _tokenId, _liquidity);
  }

  /// @dev Quotes with the V4Quoter, then swaps exact-in through the UniversalRouter with the quote as the minimum
  ///      out, checking the output equals the quote
  function _swap(Ctx memory _c, bool _zeroForOne, uint128 _amountIn) internal returns (uint256 _out) {
    (address _in, address _outToken) = _zeroForOne ? (_c.basket, _c.usdg) : (_c.usdg, _c.basket);
    // The quoter is not a view; outside a broadcast it only runs in the simulation
    (uint256 _quote,) = IV4Quoter(_c.p.quoter)
      .quoteExactInputSingle(
        IV4Quoter.QuoteExactSingleParams({
          poolKey: _c.pool, zeroForOne: _zeroForOne, exactAmount: _amountIn, hookData: ''
        })
      );
    bytes[] memory _params = new bytes[](3);
    _params[0] = abi.encode(
      IV4Router.ExactInputSingleParams({
        poolKey: _c.pool,
        zeroForOne: _zeroForOne,
        amountIn: _amountIn,
        amountOutMinimum: SafeCastLib.toUint128(_quote),
        minHopPriceX36: 0,
        hookData: ''
      })
    );
    _params[1] = abi.encode(_in, _amountIn);
    _params[2] = abi.encode(_outToken, _quote);
    bytes[] memory _inputs = new bytes[](1);
    _inputs[0] = abi.encode(
      abi.encodePacked(uint8(Actions.SWAP_EXACT_IN_SINGLE), uint8(Actions.SETTLE_ALL), uint8(Actions.TAKE_ALL)), _params
    );
    uint256 _before = IERC20(_outToken).balanceOf(_c.user);

    _start(_c);
    IPermit2(_c.p.permit2).approve(_in, _c.p.universalRouter, _amountIn, _deadline());
    IUniversalRouter(_c.p.universalRouter).execute(abi.encodePacked(_V4_SWAP), _inputs, _deadline());
    vm.stopBroadcast();

    _out = IERC20(_outToken).balanceOf(_c.user) - _before;
    console.log(_zeroForOne ? 'swap BASKET->USDG: in / quote / out' : 'swap USDG->BASKET: in / quote / out');
    console.log(_amountIn, _quote, _out);
    vm.assertEq(_out, _quote, 'swap output is not the V4Quoter quote');
  }

  /// @dev Burns the position through the PositionManager and takes both currencies back
  function _removeLiquidity(Ctx memory _c, uint256 _tokenId, uint128 _poolLiquidity) internal {
    uint256 _basket = IERC20(_c.basket).balanceOf(_c.user);
    uint256 _usdg = IERC20(_c.usdg).balanceOf(_c.user);
    bytes[] memory _params = new bytes[](2);
    _params[0] = abi.encode(_tokenId, uint128(0), uint128(0), '');
    _params[1] = abi.encode(_c.pool.currency0, _c.pool.currency1, _c.user);

    _start(_c);
    IPositionManager(_c.p.positionManager)
      .modifyLiquidities(
        abi.encode(abi.encodePacked(uint8(Actions.BURN_POSITION), uint8(Actions.TAKE_PAIR)), _params), _deadline()
      );
    vm.stopBroadcast();

    _basket = IERC20(_c.basket).balanceOf(_c.user) - _basket;
    _usdg = IERC20(_c.usdg).balanceOf(_c.user) - _usdg;
    console.log('remove liquidity: basket wei / USDG units back', _basket, _usdg);
    vm.assertGt(_basket, 0, 'no basket back');
    vm.assertGt(_usdg, 0, 'no USDG back');
    vm.assertEq(StateLibrary.getLiquidity(_c.pm, _c.pool.toId()), _poolLiquidity, 'pool liquidity not removed');
  }

  /// @dev Redeems up to the minted shares, checking each leg is `floor(shares * units / 1e18)` and never more than the
  ///      mint pulled
  function _redeem(Ctx memory _c, uint256[] memory _paid) internal {
    uint256 _shares = FixedPointMathLib.min(IERC20(_c.basket).balanceOf(_c.user), _SHARES);
    (, uint256[] memory _units) = StarrBasketVault(_c.basket).legs();
    _start(_c);
    uint256[] memory _out = StarrBasketVault(_c.basket).redeem(_shares, _c.user);
    vm.stopBroadcast();
    for (uint256 _i; _i < _out.length; ++_i) {
      vm.assertEq(_out[_i], _shares * _units[_i] / 1e18, 'redeem did not pay floor(shares * units / 1e18)');
      vm.assertLe(_out[_i], _paid[_i], 'redeem returned more than went in');
    }
    console.log('redeem: shares (basket wei)', _shares);
  }

  /// @dev Bids the floor on an idle seat: sent when `_send`, else only simulated, so the shared fork's seat stays free
  function _bid(Ctx memory _c, bool _send) internal {
    IStarrSeatAuction _seat = _c.hook.SEATS();
    vm.assertEq(_seat.auction(_c.basket).end, 0, 'seat not idle: the bid check needs a freshly deployed fork');
    (uint8 _notch,) = _c.hook.RISK_READER().riskOf(_c.basket);
    uint256 _floor = FixedPointMathLib.max(_seat.minRent(_notch), _seat.lvrRent(_c.basket));
    uint256 _before = IERC20(_c.usdg).balanceOf(_c.user);
    if (_send) _start(_c);
    else vm.startPrank(_c.user);
    IERC20(_c.usdg).approve(address(_seat), _floor);
    _seat.bid(_c.basket, _floor);
    if (_send) vm.stopBroadcast();
    else vm.stopPrank();

    IStarrSeatAuction.Auction memory _open = _seat.auction(_c.basket);
    vm.assertEq(_open.bidder, _c.user, 'bidder');
    vm.assertEq(_open.amount, _floor, 'bid amount');
    vm.assertEq(_open.end, block.timestamp + _seat.AUCTION_DURATION(), 'auction end');
    vm.assertEq(_before - IERC20(_c.usdg).balanceOf(_c.user), _floor, 'bid did not pull the floor');
    console.log(_send ? 'bid sent: floor (USDG units)' : 'bid simulated, not sent: floor (USDG units)', _floor);
  }

  /// @dev Broadcasts as the account: with its key, or as the broadcaster when it has none
  function _start(Ctx memory _c) internal {
    if (_c.key == 0) vm.startBroadcast(_c.user);
    else vm.startBroadcast(_c.key);
  }

  /// @dev Gives the account `_amount` of `_token`, inside its broadcast: from the faucet on 46630, else written on anvil
  function _give(Ctx memory _c, address _token, uint256 _amount) internal {
    if (block.chainid == _TESTNET) IFaucetToken(_token).mint(_c.user, _amount);
    else _fund(_token, _c.user, _amount);
  }

  /// @dev Permit2 expirations and call deadlines: an hour ahead of the run's block
  function _deadline() internal view returns (uint48 _time) {
    _time = SafeCastLib.toUint48(block.timestamp + 1 hours);
  }

  /// @dev The input currency's global fee growth
  function _feeGrowth(Ctx memory _c, bool _zeroForOne) internal view returns (uint256 _growth) {
    (uint256 _growth0, uint256 _growth1) = StateLibrary.getFeeGrowthGlobals(_c.pm, _c.pool.toId());
    _growth = _zeroForOne ? _growth0 : _growth1;
  }

  /// @dev Unseated, LPs earn the grade fee on the input: growth is fee per unit of in-range liquidity
  function _assertLpFee(Ctx memory _c, bool _zeroForOne, uint256 _growthBefore, uint256 _amountIn) internal view {
    uint256 _paid =
      ((_feeGrowth(_c, _zeroForOne) - _growthBefore) * StateLibrary.getLiquidity(_c.pm, _c.pool.toId())) >> 128;
    console.log('LP fee: paid / expected at feeByNotch', _paid, _amountIn * _c.fee / 1e6);
    vm.assertApproxEqAbs(_paid, _amountIn * _c.fee / 1e6, 2, 'LP fee is not feeByNotch(notch)');
  }
}
