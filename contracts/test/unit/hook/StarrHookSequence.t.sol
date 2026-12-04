// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from 'forge-std/Test.sol';
import {Vm} from 'forge-std/Vm.sol';

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {IERC20Minimal} from '@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol';
import {CustomRevert} from '@uniswap/v4-core/src/libraries/CustomRevert.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {BalanceDelta, toBalanceDelta} from '@uniswap/v4-core/src/types/BalanceDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolId} from '@uniswap/v4-core/src/types/PoolId.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {StarrHarness} from 'test/utils/StarrHarness.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

/// @notice Drives the hook, two basket pools and the seat auction through random steps and keeps ghost sums of what
///         moved. Each step asserts its own outcome and that the other basket did not move, so any unexpected revert
///         fails the run (`fail-on-revert`)
contract StarrHookSequenceHandler is StarrHarness {
  /// @notice An LP position the handler added, keyed in the PoolManager by the router and its salt
  struct Position {
    int24 lower;
    int24 upper;
    uint128 liquidity;
    bytes32 salt;
  }

  uint256 internal constant _RENT = 100;

  MockRiskReader public reader = new MockRiskReader();
  address[2] public baskets;
  address[3] public bidders = [makeAddr('bidder0'), makeAddr('bidder1'), makeAddr('bidder2')];
  address public keeper = makeAddr('keeper');
  StarrHook public hook;
  IStarrSeatAuction public seat;

  /// @notice Ghost sums per currency, basket 0, basket 1 and the quote: grade fees charged to managers on seated
  ///         swaps, and claims turned into tokens
  uint256[3] public feesCharged;
  uint256[3] public feesClaimed;
  /// @notice Ghost sums per basket of winning bids settled, of rent sent to the PoolManager by accruals and drips,
  ///         and of the tips drips paid out of it
  uint256[2] public rentPaid;
  uint256[2] public rentDonated;
  uint256[2] public tipsPaid;
  /// @notice Ghost sum of quote fee growth times liquidity that just in time positions earned; seated or not, it can
  ///         only be rent, since their swaps sell currency0 and charge the LP fee in currency0
  uint256 public jitRent;

  PoolKey[2] internal _poolKeys;
  uint256[2] internal _liquidity;
  Position[][2] internal _positions;
  /// @notice The next fresh salt, so no add lands on a position holding fees, which the test router reverts
  uint256 internal _salt = 2;

  /// @notice Asserts that a step on basket `_b % 2` leaves the other basket's seat, pool and grade unchanged
  modifier isolated(uint256 _b) {
    bytes32 _other = _snapshot(1 - _b % 2);
    _;
    assertEq(_snapshot(1 - _b % 2), _other, 'a step on one basket moved the other');
  }

  constructor() {
    deployHarness();
    _deployQuote();
    StarrBasketFactory _factory = new StarrBasketFactory(IRiskSampler(address(reader)), _QUOTE);
    hook = _deployHook(address(_factory), reader, _RENT);
    seat = hook.SEATS();
    int24 _max = TickMath.maxUsableTick(_SPACING);
    for (uint256 _b; _b < 2; ++_b) {
      baskets[_b] = _createBasket(_factory, reader);
      _poolKeys[_b] = hook.poolKeyOf(baskets[_b]);
      manager.initialize(_poolKeys[_b], TickMath.getSqrtPriceAtTick(0));
      // A full-range position that never exits keeps every bounded swap inside the price limits
      modifyLiquidityRouter.modifyLiquidity(
        _poolKeys[_b], ModifyLiquidityParams(-_max, _max, 1e18, bytes32(uint256(1))), ''
      );
      modifyLiquidityRouter.modifyLiquidity(_poolKeys[_b], ModifyLiquidityParams(-60, 60, 1e18, 0), '');
      _liquidity[_b] = 1e18;
      reader.setRisk(baskets[_b], uint8(5 + _b), false);
    }
  }

  /// @notice Swaps either way, exact in or out: reverts while frozen; seated, the LP fee is zero and the basket's
  ///         manager earns the grade fee as claims; unseated, LPs earn the grade fee and no claims are minted
  function swap(uint256 _b, bool _zeroForOne, bool _exactIn, uint256 _amount) external isolated(_b) {
    _b %= 2;
    _amount = bound(_amount, 1, 1e15);
    SwapParams memory _params = SwapParams(
      _zeroForOne,
      _exactIn ? -int256(_amount) : int256(_amount),
      _zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
    );
    (uint8 _notch, bool _frozen) = reader.riskOf(baskets[_b]);
    (uint256 _due,) = _dueRent(_b);
    uint256 _held = _escrow();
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
      swapRouter.swap(_poolKeys[_b], _params, PoolSwapTest.TestSettings(false, false), '');
      return;
    }
    _swapAndCheck(_b, _params, hook.feeByNotch(_notch));
    _accrued(_b, _held, _due);
  }

  /// @notice A bidder makes the seat its operator and turns part of its claims on a basket or the quote into tokens
  function claimFees(uint256 _who, uint256 _currency, uint256 _amount) external {
    address _owner = bidders[_who % 3];
    _currency %= 3;
    Currency _claimed = _currency == 2 ? Currency.wrap(_QUOTE) : _poolKeys[_currency].currency0;
    uint256 _held = manager.balanceOf(_owner, _claimed.toId());
    uint256 _tokens = _claimed.balanceOf(_owner);
    _amount = bound(_amount, 0, _held);
    vm.startPrank(_owner);
    manager.setOperator(address(seat), true);
    seat.claimFees(_claimed, _amount);
    vm.stopPrank();
    assertEq(manager.balanceOf(_owner, _claimed.toId()), _held - _amount, 'claims not burned from the caller');
    assertEq(_claimed.balanceOf(_owner) - _tokens, _amount, 'tokens not paid to the caller');
    feesClaimed[_currency] += _amount;
  }

  /// @notice Bids at or above the basket's floor from a funded bidder, which reverts while the basket is frozen
  function bid(uint256 _b, uint256 _who, uint256 _amount) external isolated(_b) {
    address _basket = baskets[_b % 2];
    IStarrSeatAuction.Auction memory _open = seat.auction(_basket);
    if (block.timestamp < seat.term(_basket).end || (_open.end != 0 && block.timestamp >= _open.end)) return;
    (uint8 _notch, bool _frozen) = reader.riskOf(_basket);
    uint256 _floor =
      FixedPointMathLib.max(seat.minRent(_notch), _open.amount + FixedPointMathLib.mulDivUp(_open.amount, 500, 10_000));
    _amount = bound(_amount, _floor, _floor + 1e12);
    address _bidder = bidders[_who % 3];
    IERC20Minimal(_QUOTE).transfer(_bidder, _amount);
    vm.startPrank(_bidder);
    IERC20Minimal(_QUOTE).approve(address(seat), _amount);
    if (_frozen) vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
    seat.bid(_basket, _amount);
    vm.stopPrank();
  }

  /// @notice Settles the basket's open auction after warping past its end
  function settle(uint256 _b) external isolated(_b) {
    _b %= 2;
    IStarrSeatAuction.Auction memory _open = seat.auction(baskets[_b]);
    if (_open.bidder == address(0)) return;
    if (block.timestamp < _open.end) vm.warp(_open.end);
    bool _expired = block.timestamp >= uint256(_open.end) + seat.ACTIVATION_WINDOW();
    (, bool _frozen) = reader.riskOf(baskets[_b]);
    if (_frozen && !_expired) vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
    seat.settle(baskets[_b]);
    if (!_expired && !_frozen) rentPaid[_b] += _open.amount;
  }

  /// @notice Pays a bidder's refund
  function withdrawRefund(uint256 _who) external {
    vm.prank(bidders[_who % 3]);
    seat.withdrawRefund();
  }

  /// @notice Drips the basket's rent, which must pay out exactly the basket's due rent, or nothing with no liquidity
  ///         in range: the keeper's tip, and the rest to the PoolManager. Books both
  function drip(uint256 _b) public isolated(_b) {
    _b %= 2;
    (uint256 _due, uint256 _tip) = _dueRent(_b);
    uint256 _held = _escrow();
    uint256 _tips = IERC20Minimal(_QUOTE).balanceOf(keeper);
    vm.prank(keeper);
    seat.drip(baskets[_b]);
    assertEq(_held - _escrow(), _due, 'drip paid other than the basket due');
    assertEq(IERC20Minimal(_QUOTE).balanceOf(keeper) - _tips, _tip, 'tip other than its window share, capped at due');
    rentDonated[_b] += _due - _tip;
    tipsPaid[_b] += _tip;
  }

  /// @notice Regrades, freezes or unfreezes a basket; notches above 11 read as 11
  function setRisk(uint256 _b, uint8 _notch, bool _frozen) external isolated(_b) {
    reader.setRisk(baskets[_b % 2], _notch, _frozen);
  }

  /// @notice Moves the clock forward; the fuzzer keeps a handler's warps across calls
  function warp(uint256 _seconds) external {
    vm.warp(block.timestamp + bound(_seconds, 1, 12 hours));
  }

  /// @notice Removes part or all of a basket's LP position, frozen or not, or re-adds it once empty
  function modifyLiquidity(uint256 _b, uint256 _amount) external isolated(_b) {
    _b %= 2;
    uint256 _held = _liquidity[_b];
    // Liquidity stays 0 or at least 1e9, since the test router reverts a removal that returns no tokens, and an
    // add happens only on an empty position, since it also reverts an add whose collected fees exceed the deposit
    int256 _delta =
      _held == 0 ? int256(bound(_amount, 1e9, 1e18)) : -int256(_held <= 2e9 ? _held : bound(_amount, 1e9, _held - 1e9));
    _modify(_b, -60, 60, _delta, 0);
    _liquidity[_b] = uint256(int256(_held) + _delta);
  }

  /// @notice Another LP adds a fresh position up to five tick spacings either side of the price, in range or not
  function addLiquidity(uint256 _b, int256 _offset, uint256 _width, uint256 _amount) external isolated(_b) {
    _b %= 2;
    int24 _lower = _spacingBelow(_b) + int24(bound(_offset, -5, 5)) * _SPACING;
    int24 _upper = _lower + int24(int256(bound(_width, 1, 4))) * _SPACING;
    uint128 _added = uint128(bound(_amount, 1e9, 1e20));
    bytes32 _fresh = bytes32(_salt++);
    _modify(_b, _lower, _upper, int256(uint256(_added)), _fresh);
    _positions[_b].push(Position(_lower, _upper, _added, _fresh));
  }

  /// @notice An LP removes half or all of one of the added positions, frozen or not; LP exits never revert
  function removeLiquidity(uint256 _b, uint256 _index, bool _all) external isolated(_b) {
    _b %= 2;
    Position[] storage _held = _positions[_b];
    if (_held.length == 0) return;
    _index %= _held.length;
    Position memory _p = _held[_index];
    // Half stays at least 1e9, since the test router reverts a removal that returns no tokens
    uint128 _removed = _all || _p.liquidity < 2e9 ? _p.liquidity : _p.liquidity / 2;
    _modify(_b, _p.lower, _p.upper, -int256(uint256(_removed)), _p.salt);
    if (_removed == _p.liquidity) {
      _held[_index] = _held[_held.length - 1];
      _held.pop();
    } else {
      _held[_index].liquidity = _p.liquidity - _removed;
    }
  }

  /// @notice Adds a position one tick spacing wide around the price, up to 1e6 times the resting liquidity, swaps
  ///         currency0 in, drips or adds another position in the same block, and removes it. It must earn no rent:
  ///         the accrual before its add paid out everything due, and nothing accrues within a block
  function jit(uint256 _b, uint256 _action, uint256 _amount, uint256 _swapIn) external isolated(_b) {
    _b %= 2;
    int24 _lower = _spacingBelow(_b);
    int256 _added = int256(bound(_amount, 1e9, 1e24));
    bytes32 _jit = bytes32(_salt++);
    _modify(_b, _lower, _lower + _SPACING, _added, _jit);
    uint256 _growth = _growth1Last(_b, _lower, _jit);
    _jitAction(_b, _action % 3, _lower, _swapIn);
    _modify(_b, _lower, _lower + _SPACING, -_added, _jit);
    uint256 _earned = (_growth1Last(_b, _lower, _jit) - _growth) * uint256(_added) >> 128;
    assertEq(_earned, 0, 'a just in time position earned rent accrued before it was added');
    jitRent += _earned;
  }

  /// @dev The action a just in time position wraps: a swap selling currency0, a drip, which a frozen basket's swap
  ///      becomes since it would revert, or another position added
  function _jitAction(uint256 _b, uint256 _action, int24 _lower, uint256 _swapIn) internal {
    (uint8 _notch, bool _frozen) = reader.riskOf(baskets[_b]);
    if (_action == 0 && !_frozen) {
      _swapAndCheck(
        _b, SwapParams(true, -int256(bound(_swapIn, 1, 1e15)), TickMath.MIN_SQRT_PRICE + 1), hook.feeByNotch(_notch)
      );
    } else if (_action < 2) {
      drip(_b);
    } else {
      bytes32 _other = bytes32(_salt++);
      _modify(_b, _lower - _SPACING, _lower + 2 * _SPACING, 1e18, _other);
      _positions[_b].push(Position(_lower - _SPACING, _lower + 2 * _SPACING, 1e18, _other));
    }
  }

  /// @dev Adds or removes liquidity, which first accrues the basket's due rent, and books it
  function _modify(uint256 _b, int24 _lower, int24 _upper, int256 _delta, bytes32 _positionSalt) internal {
    (uint256 _due,) = _dueRent(_b);
    uint256 _held = _escrow();
    modifyLiquidityRouter.modifyLiquidity(
      _poolKeys[_b], ModifyLiquidityParams(_lower, _upper, _delta, _positionSalt), ''
    );
    _accrued(_b, _held, _due);
  }

  /// @dev An accrual must donate exactly the basket's due rent, with no tip
  function _accrued(uint256 _b, uint256 _escrowBefore, uint256 _due) internal {
    assertEq(_escrowBefore - _escrow(), _due, 'accrual paid other than the basket due');
    rentDonated[_b] += _due;
  }

  function _escrow() internal view returns (uint256) {
    return IERC20Minimal(_QUOTE).balanceOf(address(seat));
  }

  /// @dev The tick spacing multiple at or below the basket's price
  function _spacingBelow(uint256 _b) internal view returns (int24 _lower) {
    (, int24 _tick,,) = StateLibrary.getSlot0(manager, _poolKeys[_b].toId());
    _lower = _tick / _SPACING * _SPACING;
    if (_tick < _lower) _lower -= _SPACING;
  }

  /// @dev A position's quote fee growth inside as of its last change
  function _growth1Last(uint256 _b, int24 _lower, bytes32 _positionSalt) internal view returns (uint256 _growth) {
    (,, _growth) = StateLibrary.getPositionInfo(
      manager, _poolKeys[_b].toId(), address(modifyLiquidityRouter), _lower, _lower + _SPACING, _positionSalt
    );
  }

  /// @dev Swaps on an unfrozen basket and checks where its grade fee went, against the pool's own delta and LP fee
  function _swapAndCheck(uint256 _b, SwapParams memory _params, uint24 _gradeFee) internal {
    bool _unspecified1 = (_params.amountSpecified < 0) == _params.zeroForOne;
    uint256 _feeId = (_unspecified1 ? Currency.wrap(_QUOTE) : _poolKeys[_b].currency0).toId();
    address _manager = seat.manager(baskets[_b]);
    uint256 _claimsBefore = manager.balanceOf(_manager, _feeId);
    uint256 _totalBefore = _totalClaims(_feeId);
    vm.recordLogs();
    BalanceDelta _paid = swapRouter.swap(_poolKeys[_b], _params, PoolSwapTest.TestSettings(false, false), '');
    (BalanceDelta _raw, uint24 _lpFee) = _poolSwap();
    int256 _rawUnspecified = _unspecified1 ? _raw.amount1() : _raw.amount0();
    // The hook delta is the gap between the pool's delta and what the swapper paid
    uint256 _fee = uint256(_rawUnspecified - (_unspecified1 ? _paid.amount1() : _paid.amount0()));
    bool _seated = _manager != address(0);
    assertEq(_lpFee, _seated ? 0 : _gradeFee, 'LP fee');
    assertEq(_fee, _seated ? FixedPointMathLib.abs(_rawUnspecified) * _gradeFee / 1e6 : 0, 'hook fee');
    assertEq(manager.balanceOf(_manager, _feeId) - _claimsBefore, _fee, 'fee not minted to the manager');
    assertEq(_totalClaims(_feeId) - _totalBefore, _fee, 'claims minted to another account');
    feesCharged[_unspecified1 ? 2 : _b] += _fee;
  }

  /// @dev The rent a payout of basket `_b` moves now, from its own seat words: the rent vested since the last payout
  ///      and the carry's share of that time, rounded up, or nothing with no liquidity in range; and a drip's tip out
  ///      of it, the hourly tip prorated to that time, counting at most one hour
  function _dueRent(uint256 _b) internal view returns (uint256 _due, uint256 _tip) {
    if (StateLibrary.getLiquidity(manager, _poolKeys[_b].toId()) == 0) return (0, 0);
    uint256 _slot = uint256(keccak256(abi.encode(baskets[_b], uint256(13))));
    uint256[5] memory _w;
    for (uint256 _i; _i < 5; ++_i) {
      _w[_i] = uint256(vm.load(address(seat), bytes32(_slot + 2 + _i)));
    }
    // term end, rent, rent paid, carry and last payout; the term packs its end above the manager's 160 bits
    (uint256 _end, uint256 _rent, uint256 _paid, uint256 _carry) = (uint40(_w[0] >> 160), _w[1], _w[2], _w[3]);
    uint256 _term = seat.TERM_DURATION();
    uint256 _vested = _end == 0 ? 0 : _rent * FixedPointMathLib.min(block.timestamp + _term - _end, _term) / _term;
    uint256 _elapsed = block.timestamp - _w[4];
    _due = _vested - _paid + FixedPointMathLib.min(_carry, FixedPointMathLib.mulDivUp(_carry, _elapsed, _term));
    _tip = FixedPointMathLib.min(seat.KEEPER_TIP() * FixedPointMathLib.min(_elapsed, 1 hours) / 1 hours, _due);
  }

  /// @dev Hashes a basket's seat words (auction, term, rent, rent paid, carry, last drip), its pool's price,
  ///      liquidity and fee growth, and its grade
  function _snapshot(uint256 _b) internal view returns (bytes32) {
    uint256 _slot = uint256(keccak256(abi.encode(baskets[_b], uint256(13))));
    bytes32[7] memory _seat;
    for (uint256 _i; _i < 7; ++_i) {
      _seat[_i] = vm.load(address(seat), bytes32(_slot + _i));
    }
    PoolId _id = _poolKeys[_b].toId();
    (uint256 _growth0, uint256 _growth1) = StateLibrary.getFeeGrowthGlobals(manager, _id);
    (uint8 _notch, bool _frozen) = reader.riskOf(baskets[_b]);
    return keccak256(
      abi.encode(
        _seat,
        manager.extsload(StateLibrary._getPoolStateSlot(_id)),
        StateLibrary.getLiquidity(manager, _id),
        _growth0,
        _growth1,
        _notch,
        _frozen
      )
    );
  }

  /// @dev Every claim the seat or a bidder, the only possible manager, holds for one currency id
  function _totalClaims(uint256 _id) internal view returns (uint256 _total) {
    _total = manager.balanceOf(address(seat), _id);
    for (uint256 _w; _w < 3; ++_w) {
      _total += manager.balanceOf(bidders[_w], _id);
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

/// @notice Invariants of the hook and the seat auction over random sequences of swaps, bids, settles, refunds, fee
///         claims, drips, freezes, warps, LP adds and exits by several positions, and just in time positions, on two
///         baskets. Per-step properties live in the handler: a seated swap pays the grade fee to the basket's manager
///         with a zero LP fee, an unseated one pays it to LPs and mints no claims, claims burn only from the caller,
///         every swap and liquidity change first donates exactly the basket's due rent, swaps and bids revert while
///         frozen, LP exits never revert, a just in time position earns no rent, and no step on one basket moves the
///         other's seat, pool or grade
contract UnitStarrHookSequence is Test {
  StarrHookSequenceHandler internal _handler;

  function setUp() public {
    _handler = new StarrHookSequenceHandler();
    targetContract(address(_handler));
    bytes4[] memory _excluded = new bytes4[](1);
    _excluded[0] = _handler.deployHarness.selector;
    excludeSelector(FuzzSelector(address(_handler), _excluded));
  }

  /// @notice After each run, one drip a term later has paid out exactly each basket's rent paid in, as donations plus
  ///         tips: every term has ended, so its rent has vested, and the carry's share of a term is all of it
  function afterInvariant() external {
    vm.warp(block.timestamp + _handler.seat().TERM_DURATION());
    _handler.drip(0);
    _handler.drip(1);
    for (uint256 _b; _b < 2; ++_b) {
      assertEq(_paidOut(_b), _handler.rentPaid(_b), 'rent left in escrow or overpaid');
    }
  }

  /// forge-config: default.invariant.fail-on-revert = true
  /// forge-config: ci.invariant.fail-on-revert = true
  function invariant_Accounting() external view {
    IPoolManager _manager = _handler.manager();
    IStarrSeatAuction _seat = _handler.seat();
    address _hook = address(_handler.hook());
    Currency[3] memory _currencies = [
      Currency.wrap(_handler.baskets(0)), Currency.wrap(_handler.baskets(1)), Currency.wrap(address(type(uint160).max))
    ];
    for (uint256 _c; _c < 3; ++_c) {
      uint256 _id = _currencies[_c].toId();
      assertEq(_currencies[_c].balanceOf(_hook), 0, 'hook holds tokens');
      assertEq(_manager.balanceOf(_hook, _id), 0, 'hook holds claims');
      assertEq(_manager.balanceOf(address(_seat), _id), 0, 'seat holds claims');
      uint256 _held;
      for (uint256 _w; _w < 3; ++_w) {
        _held += _manager.balanceOf(_handler.bidders(_w), _id);
      }
      assertEq(_held + _handler.feesClaimed(_c), _handler.feesCharged(_c), 'claims held and claimed differ from fees');
    }

    uint256 _escrow;
    for (uint256 _w; _w < 3; ++_w) {
      _escrow += _seat.refunds(_handler.bidders(_w));
    }
    for (uint256 _b; _b < 2; ++_b) {
      assertLe(_paidOut(_b), _handler.rentPaid(_b), 'more rent donated and tipped than paid in');
      _escrow += _seat.auction(_handler.baskets(_b)).amount + _handler.rentPaid(_b) - _paidOut(_b);
    }
    assertEq(
      _currencies[2].balanceOf(address(_seat)), _escrow, 'escrow differs from the open bids, refunds and unpaid rent'
    );
    assertEq(_handler.jitRent(), 0, 'a just in time position earned rent accrued before it was added');
  }

  /// @dev The rent a basket's drips paid out: donated to its LPs or tipped to the keeper
  function _paidOut(uint256 _b) internal view returns (uint256) {
    return _handler.rentDonated(_b) + _handler.tipsPaid(_b);
  }
}
