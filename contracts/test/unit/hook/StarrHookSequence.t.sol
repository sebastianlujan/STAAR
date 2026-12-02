// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from 'forge-std/Test.sol';
import {Vm} from 'forge-std/Vm.sol';

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {IERC20Minimal} from '@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol';
import {CustomRevert} from '@uniswap/v4-core/src/libraries/CustomRevert.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {BalanceDelta, toBalanceDelta} from '@uniswap/v4-core/src/types/BalanceDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

/// @notice Drives the hook, its pool and its seat auction through random steps and keeps ghost sums of what moved.
///         Each step asserts its own outcome, so any unexpected revert fails the run (`fail-on-revert`)
contract StarrHookSequenceHandler is PoolManagerHarness {
  int24 internal constant _SPACING = 60;
  uint24 internal constant _CAP = 500;
  uint40 internal constant _AUCTION = 15 minutes;
  uint256 internal constant _RENT = 100;

  address public basket = makeAddr('basket');
  MockRiskReader public reader = new MockRiskReader();
  address[3] public bidders = [makeAddr('bidder0'), makeAddr('bidder1'), makeAddr('bidder2')];
  StarrHook public hook;
  IStarrSeatAuction public seat;
  PoolKey internal _poolKey;

  /// @notice Ghost sums per currency: manager fees charged on swaps, fee claims donated by drips, and claims turned
  ///         into tokens
  uint256[2] public feesCharged;
  uint256[2] public claimsDonated;
  uint256[2] public feesClaimed;
  /// @notice Ghost sums of winning bids settled and of rent sent to the PoolManager by drips
  uint256 public rentPaid;
  uint256 public rentDonated;

  uint256 internal _liquidity;

  constructor() {
    deployHarness();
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
      abi.encode(address(manager), reader, basket, currency0, currency1, _SPACING, _fees, _config),
      _where
    );
    hook = StarrHook(_where);
    seat = hook.SEAT();
    _poolKey = PoolKey(currency0, currency1, LPFeeLibrary.DYNAMIC_FEE_FLAG, _SPACING, IHooks(_where));
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
    // A full-range position that never exits keeps every bounded swap inside the price limits
    int24 _max = TickMath.maxUsableTick(_SPACING);
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-_max, _max, 1e18, bytes32(uint256(1))), '');
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-60, 60, 1e18, 0), '');
    _liquidity = 1e18;
    reader.setRisk(basket, 5, false);
  }

  /// @notice Swaps either way, exact in or out: reverts while frozen, else charges the seated rate, within the cap
  function swap(bool _zeroForOne, bool _exactIn, uint256 _amount) external {
    _amount = bound(_amount, 1, 1e15);
    SwapParams memory _params = SwapParams(
      _zeroForOne,
      _exactIn ? -int256(_amount) : int256(_amount),
      _zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
    );
    (, bool _frozen) = reader.riskOf(basket);
    if (_frozen) {
      vm.expectRevert(
        abi.encodeWithSelector(
          CustomRevert.WrappedError.selector,
          address(hook),
          IHooks.beforeSwap.selector,
          abi.encodeWithSelector(IStarrHook.StarrHook_Frozen.selector),
          abi.encodeWithSelector(Hooks.HookCallFailed.selector)
        )
      );
      swapRouter.swap(_poolKey, _params, PoolSwapTest.TestSettings(false, false), '');
      return;
    }

    bool _unspecified1 = _exactIn == _zeroForOne;
    uint256 _feeId = (_unspecified1 ? currency1 : currency0).toId();
    (address _beneficiary, uint24 _rate) = seat.seat();
    uint256 _claimsBefore = manager.balanceOf(_beneficiary, _feeId);
    uint256 _totalBefore = _totalClaims(_feeId);
    vm.recordLogs();
    BalanceDelta _paid = swapRouter.swap(_poolKey, _params, PoolSwapTest.TestSettings(false, false), '');
    (BalanceDelta _raw,) = _poolSwap();
    int256 _rawUnspecified = _unspecified1 ? _raw.amount1() : _raw.amount0();
    // The hook delta is the gap between the pool's delta and what the swapper paid
    uint256 _fee = uint256(_rawUnspecified - (_unspecified1 ? _paid.amount1() : _paid.amount0()));
    assertEq(_fee, FixedPointMathLib.abs(_rawUnspecified) * _rate / 1e6, 'fee not at the seated rate');
    assertLe(_fee, FixedPointMathLib.abs(_rawUnspecified) * _CAP / 1e6, 'fee above the cap');
    assertEq(manager.balanceOf(_beneficiary, _feeId) - _claimsBefore, _fee, 'fee not minted to the beneficiary');
    assertEq(_totalClaims(_feeId) - _totalBefore, _fee, 'claims minted to another account');
    feesCharged[_unspecified1 ? 1 : 0] += _fee;
  }

  /// @notice A bidder makes the seat its operator and turns part of its claims into tokens
  function claimFees(uint256 _who, bool _one, uint256 _amount) external {
    address _owner = bidders[_who % 3];
    Currency _currency = _one ? currency1 : currency0;
    uint256 _held = manager.balanceOf(_owner, _currency.toId());
    uint256 _tokens = _currency.balanceOf(_owner);
    _amount = bound(_amount, 0, _held);
    vm.startPrank(_owner);
    manager.setOperator(address(seat), true);
    seat.claimFees(_currency, _amount);
    vm.stopPrank();
    assertEq(manager.balanceOf(_owner, _currency.toId()), _held - _amount, 'claims not burned from the caller');
    assertEq(_currency.balanceOf(_owner) - _tokens, _amount, 'tokens not paid to the caller');
    feesClaimed[_one ? 1 : 0] += _amount;
  }

  /// @notice Bids at or above the floor from a funded bidder, which reverts while frozen
  function bid(uint256 _who, uint256 _amount) external {
    IStarrSeatAuction.Auction memory _open = seat.auction();
    if (block.timestamp < seat.term().end || (_open.end != 0 && block.timestamp >= _open.end)) return;
    (uint8 _notch, bool _frozen) = reader.riskOf(basket);
    uint256 _floor =
      FixedPointMathLib.max(seat.minRent(_notch), _open.amount + FixedPointMathLib.mulDivUp(_open.amount, 500, 10_000));
    _amount = bound(_amount, _floor, _floor + 1e12);
    address _bidder = bidders[_who % 3];
    currency1.transfer(_bidder, _amount);
    vm.startPrank(_bidder);
    IERC20Minimal(Currency.unwrap(currency1)).approve(address(seat), _amount);
    if (_frozen) vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
    seat.bid(_amount);
    vm.stopPrank();
  }

  /// @notice Settles the open auction after warping past its end
  function settle() external {
    IStarrSeatAuction.Auction memory _open = seat.auction();
    if (_open.bidder == address(0)) return;
    if (block.timestamp < _open.end) vm.warp(_open.end);
    seat.settle();
    rentPaid += _open.amount;
  }

  /// @notice Pays a bidder's refund
  function withdrawRefund(uint256 _who) external {
    vm.prank(bidders[_who % 3]);
    seat.withdrawRefund();
  }

  /// @notice Drips, booking the claims it burns and the rent it sends to the PoolManager
  function drip() external {
    uint256 _claim0 = manager.balanceOf(address(seat), currency0.toId());
    uint256 _claim1 = manager.balanceOf(address(seat), currency1.toId());
    uint256 _escrow = currency1.balanceOf(address(seat));
    seat.drip();
    claimsDonated[0] += _claim0 - manager.balanceOf(address(seat), currency0.toId());
    claimsDonated[1] += _claim1 - manager.balanceOf(address(seat), currency1.toId());
    rentDonated += _escrow - currency1.balanceOf(address(seat));
  }

  /// @notice Regrades, freezes or unfreezes the basket; notches above 11 read as 11
  function setRisk(uint8 _notch, bool _frozen) external {
    reader.setRisk(basket, _notch, _frozen);
  }

  /// @notice Moves the clock forward; the fuzzer keeps a handler's warps across calls
  function warp(uint256 _seconds) external {
    vm.warp(block.timestamp + bound(_seconds, 1, 12 hours));
  }

  /// @notice Removes part or all of the LP position, frozen or not, or re-adds it once empty
  function modifyLiquidity(uint256 _amount) external {
    // Liquidity stays 0 or at least 1e9, since the test router reverts a removal that returns no tokens, and an
    // add happens only on an empty position, since it also reverts an add whose collected fees exceed the deposit
    int256 _delta = _liquidity == 0
      ? int256(bound(_amount, 1e9, 1e18))
      : -int256(_liquidity <= 2e9 ? _liquidity : bound(_amount, 1e9, _liquidity - 1e9));
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(-60, 60, _delta, 0), '');
    _liquidity = uint256(int256(_liquidity) + _delta);
  }

  /// @dev Every claim the seat or a bidder, the only possible manager, holds for one currency id
  function _totalClaims(uint256 _id) internal view returns (uint256 _total) {
    _total = manager.balanceOf(address(seat), _id);
    for (uint256 _b; _b < 3; ++_b) {
      _total += manager.balanceOf(bidders[_b], _id);
    }
  }

  /// @dev The swap's delta before the hook delta and its LP fee, from the PoolManager's Swap event
  function _poolSwap() internal view returns (BalanceDelta, uint24) {
    Vm.Log[] memory _logs = vm.getRecordedLogs();
    for (uint256 _i; _i < _logs.length; ++_i) {
      if (_logs[_i].emitter == address(manager) && _logs[_i].topics[0] == IPoolManager.Swap.selector) {
        (int128 _amount0, int128 _amount1,,,, uint24 _fee) =
          abi.decode(_logs[_i].data, (int128, int128, uint160, uint128, int24, uint24));
        return (toBalanceDelta(_amount0, _amount1), _fee);
      }
    }
    revert('no Swap event');
  }
}

/// @notice Invariants of the hook and its seat auction over random sequences of swaps, bids, settles, refunds, fee
///         claims, drips, freezes, warps and LP exits. Per-step properties live in the handler: the fee is at the
///         seated rate and within the 5 bps cap, swaps revert while frozen and succeed while live, and LP exits
///         never revert
contract UnitStarrHookSequence is Test {
  StarrHookSequenceHandler internal _handler;

  function setUp() public {
    _handler = new StarrHookSequenceHandler();
    targetContract(address(_handler));
    bytes4[] memory _excluded = new bytes4[](1);
    _excluded[0] = PoolManagerHarness.deployHarness.selector;
    excludeSelector(FuzzSelector(address(_handler), _excluded));
  }

  /// @notice After each run, hourly drips until one donates no rent have donated exactly the rent paid in. Each drip
  ///         pays at most 1/24 of the rent and the carry left, so a large carry drains geometrically, over days
  function afterInvariant() external {
    for (uint256 _i; _i < 1000; ++_i) {
      uint256 _donated = _handler.rentDonated();
      vm.warp(block.timestamp + 1 hours);
      _handler.drip();
      if (_handler.rentDonated() == _donated) break;
    }
    assertEq(_handler.rentDonated(), _handler.rentPaid(), 'rent left in escrow or overpaid');
  }

  /// forge-config: default.invariant.fail-on-revert = true
  /// forge-config: ci.invariant.fail-on-revert = true
  function invariant_Accounting() external view {
    IPoolManager _manager = _handler.manager();
    IStarrSeatAuction _seat = _handler.seat();
    address _hook = address(_handler.hook());
    Currency[2] memory _currencies = [_handler.currency0(), _handler.currency1()];
    for (uint256 _i; _i < 2; ++_i) {
      uint256 _id = _currencies[_i].toId();
      assertEq(_currencies[_i].balanceOf(_hook), 0, 'hook holds tokens');
      assertEq(_manager.balanceOf(_hook, _id), 0, 'hook holds claims');
      uint256 _paidToManagers;
      for (uint256 _b; _b < 3; ++_b) {
        _paidToManagers += _manager.balanceOf(_handler.bidders(_b), _id);
      }
      assertEq(
        _manager.balanceOf(address(_seat), _id) + _paidToManagers + _handler.claimsDonated(_i)
          + _handler.feesClaimed(_i),
        _handler.feesCharged(_i),
        'claims escrowed, paid, donated and claimed differ from the fees charged'
      );
    }

    uint256 _refunds;
    for (uint256 _b; _b < 3; ++_b) {
      _refunds += _seat.refunds(_handler.bidders(_b));
    }
    assertLe(_handler.rentDonated(), _handler.rentPaid(), 'more rent donated than paid in');
    assertEq(
      _currencies[1].balanceOf(address(_seat)),
      _seat.auction().amount + _refunds + _handler.rentPaid() - _handler.rentDonated(),
      'escrow differs from the open bid, refunds and undonated rent'
    );
  }
}
