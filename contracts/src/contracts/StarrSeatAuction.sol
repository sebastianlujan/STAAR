// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {SafeCallback} from '@uniswap/v4-periphery/src/base/SafeCallback.sol';
import {IRiskGrader} from 'interfaces/IRiskGrader.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeTransferLib} from 'solady/utils/SafeTransferLib.sol';

/// @title StarrSeatAuction
/// @notice Sells each basket pool's fee rights for a fixed term in an English auction paid in currency1: the seat
///         holder earns the whole grade fee, and LPs earn the rent instead
/// @dev One contract runs every basket's auction, keyed by the basket, and derives the basket's pool key.
///      No owner and no setters. Outbid amounts are pulled through `withdrawRefund`, and a sitting manager is
///      never cut off: bidding reopens only after the term ends. The winning rent stays in escrow and vests over
///      the term. Before every swap and liquidity change the hook calls `accrue`, which donates the rent accrued
///      since the last payout to the liquidity in range, so rent reaches the liquidity that was in range while it
///      accrued. `drip` does the same for idle pools, less a tip for the keeper that calls it
contract StarrSeatAuction is SafeCallback, IStarrSeatAuction {
  /// @notice One basket's auction, term and rent escrow
  /// @param auction The open auction
  /// @param term The current or last term
  /// @param rent The rent of the current or last term, in currency1 units
  /// @param rentPaid The part of `rent` already paid out, donated or tipped
  /// @param carry Rent of earlier terms not yet paid out
  /// @param lastDrip When an accrual or a drip last paid out rent, or moved it to the carry
  struct Seat {
    Auction auction;
    Term term;
    uint256 rent;
    uint256 rentPaid;
    uint256 carry;
    uint40 lastDrip;
  }

  /// @notice Number of risk notches, 0 = A+ to 11 = D-
  uint256 internal constant _NOTCHES = 12;
  /// @notice Basis points denominator
  uint256 internal constant _BPS = 10_000;
  /// @notice Minimum raise over the high bid, in basis points
  uint256 internal constant _MIN_INCREMENT_BPS = 500;
  /// @notice Anti-sniping window: a bid closer than this to the end moves the end to now plus this
  uint40 internal constant _EXTENSION = 5 minutes;
  /// @inheritdoc IStarrSeatAuction
  uint40 public constant ACTIVATION_WINDOW = 1 hours;
  /// @notice Longest auction or term, so end times cannot overflow uint40
  uint40 internal constant _MAX_DURATION = 365 days;
  /// @notice The tip basis: a drip tips `KEEPER_TIP` per this much time since the last payout, counting at most this
  uint40 internal constant _DRIP_WINDOW = 1 hours;
  /// @notice The LVR rent's denominator: the 4 of `sigma^2 / 4`, a 365-day year and the two WADs of `sigma^2`
  uint256 internal constant _LVR_DENOMINATOR = 4 * 365 days * 1e36;

  /// @inheritdoc IStarrSeatAuction
  address public immutable HOOK;

  /// @inheritdoc IStarrSeatAuction
  uint40 public immutable AUCTION_DURATION;

  /// @inheritdoc IStarrSeatAuction
  uint40 public immutable TERM_DURATION;

  /// @inheritdoc IStarrSeatAuction
  uint256 public immutable KEEPER_TIP;

  /// @notice The risk reader
  IRiskReader internal immutable _RISK_READER;
  /// @notice Every basket pool's currency1, the rent token
  Currency internal immutable _QUOTE;
  /// @notice Every basket pool's tick spacing
  int24 internal immutable _TICK_SPACING;

  /// @notice The bid floor per notch
  uint256[12] internal _minRent;

  /// @inheritdoc IStarrSeatAuction
  mapping(address _bidder => uint256 _amount) public refunds;

  /// @notice Each basket's auction, term and rent escrow
  mapping(address _basket => Seat _seat) internal _seats;

  /// @notice Each basket's LVR rent, snapshotted by the bid that opened its last auction
  mapping(address _basket => uint256 _rent) internal _openingLvrRent;

  /// @notice Binds the auction to the hook's basket pools with an immutable config
  /// @dev Tips accrue at most `keeperTip` per hour of payouts, so a term pays about `keeperTip * termDuration /
  ///      1 hours` in tips, 24 tips for a 1-day term. Requiring that below the lowest floor, `minRent[0]`, leaves LPs
  ///      most of every rent, even if the manager keeps every tip
  /// @param _poolManager The PoolManager
  /// @param _riskReader The risk reader
  /// @param _hook The hook of every basket pool
  /// @param _quote Every basket pool's currency1, the rent token
  /// @param _tickSpacing Every basket pool's tick spacing
  /// @param _config The durations, the bid floor per notch and the keeper tip
  constructor(
    IPoolManager _poolManager,
    IRiskReader _riskReader,
    address _hook,
    Currency _quote,
    int24 _tickSpacing,
    Config memory _config
  ) SafeCallback(_poolManager) {
    if (
      address(_poolManager) == address(0) || address(_riskReader) == address(0) || _hook == address(0)
        || Currency.unwrap(_quote) == address(0) || _config.auctionDuration == 0 || _config.termDuration == 0
        || _config.auctionDuration > _MAX_DURATION || _config.termDuration > _MAX_DURATION || _config.minRent[0] == 0
        || _config.keeperTip * _config.termDuration >= _config.minRent[0] * _DRIP_WINDOW
    ) revert StarrSeatAuction_InvalidConfig();
    for (uint256 _i = 1; _i < _NOTCHES; ++_i) {
      if (_config.minRent[_i] < _config.minRent[_i - 1]) revert StarrSeatAuction_InvalidConfig();
    }

    HOOK = _hook;
    AUCTION_DURATION = _config.auctionDuration;
    TERM_DURATION = _config.termDuration;
    KEEPER_TIP = _config.keeperTip;
    _RISK_READER = _riskReader;
    _QUOTE = _quote;
    _TICK_SPACING = _tickSpacing;
    _minRent = _config.minRent;
  }

  /// @inheritdoc IStarrSeatAuction
  function bid(address _basket, uint256 _amount) external {
    Seat storage _seat = _seats[_basket];
    if (block.timestamp < _seat.term.end) revert StarrSeatAuction_TermActive();
    // Only the hook initializes pools with it as their hook
    (uint160 _sqrtPriceX96,,,) = StateLibrary.getSlot0(poolManager, _poolKey(_basket).toId());
    if (_sqrtPriceX96 == 0) revert StarrSeatAuction_PoolNotInitialized();
    (uint8 _notch, bool _frozen) = _RISK_READER.riskOf(_basket);
    if (_frozen) revert StarrSeatAuction_Frozen();

    Auction memory _previous = _seat.auction;
    uint40 _end = _previous.end;
    uint256 _floor;
    if (_end == 0) {
      _end = uint40(block.timestamp) + AUCTION_DURATION;
      // Snapshot at the opening bid, so liquidity added during the auction cannot move its floor
      _floor = _lvrRent(_basket, _sqrtPriceX96);
      _openingLvrRent[_basket] = _floor;
    } else {
      if (block.timestamp >= _end) revert StarrSeatAuction_AuctionEnded();
      _floor = FixedPointMathLib.max(
        _openingLvrRent[_basket],
        _previous.amount + FixedPointMathLib.mulDivUp(_previous.amount, _MIN_INCREMENT_BPS, _BPS)
      );
    }
    _floor = FixedPointMathLib.max(minRent(_notch), _floor);
    if (_amount < _floor) revert StarrSeatAuction_BidTooLow();

    if (_previous.bidder != address(0)) refunds[_previous.bidder] += _previous.amount;
    if (_end - block.timestamp < _EXTENSION) _end = uint40(block.timestamp) + _EXTENSION;
    _seat.auction = Auction({bidder: msg.sender, end: _end, amount: _amount});
    emit BidPlaced(_basket, msg.sender, _amount, _end);

    SafeTransferLib.safeTransferFrom(Currency.unwrap(_QUOTE), msg.sender, address(this), _amount);
  }

  /// @inheritdoc IStarrSeatAuction
  function settle(address _basket) external {
    Seat storage _seat = _seats[_basket];
    Auction memory _winning = _seat.auction;
    if (_winning.bidder == address(0)) revert StarrSeatAuction_NoAuction();
    if (block.timestamp < _winning.end) revert StarrSeatAuction_AuctionNotEnded();

    if (block.timestamp >= uint256(_winning.end) + ACTIVATION_WINDOW) {
      delete _seat.auction;
      refunds[_winning.bidder] += _winning.amount;
      emit AuctionExpired(_basket, _winning.bidder, _winning.amount);
      return;
    }
    (, bool _frozen) = _RISK_READER.riskOf(_basket);
    if (_frozen) revert StarrSeatAuction_Frozen();

    uint40 _termEnd = uint40(block.timestamp) + TERM_DURATION;
    _seat.term = Term({manager: _winning.bidder, end: _termEnd});
    _seat.carry += _seat.rent - _seat.rentPaid;
    _seat.rent = _winning.amount;
    _seat.rentPaid = 0;
    delete _seat.auction;
    emit Settled(_basket, _winning.bidder, _winning.amount, _termEnd);
  }

  /// @inheritdoc IStarrSeatAuction
  function withdrawRefund() external {
    uint256 _amount = refunds[msg.sender];
    if (_amount == 0) return;
    refunds[msg.sender] = 0;
    emit RefundWithdrawn(msg.sender, _amount);

    SafeTransferLib.safeTransfer(Currency.unwrap(_QUOTE), msg.sender, _amount);
  }

  /// @inheritdoc IStarrSeatAuction
  function drip(address _basket) external {
    // A reverting poke must never lock the rent in escrow, since neither contract can be replaced
    try IRiskGrader(address(_RISK_READER)).poke(_basket) {} catch {}

    (uint256 _due, uint256 _elapsed) = _book(_basket);
    if (_due == 0) return;
    // The tip scales with the time since the last payout, so dripping more often than hourly never pays more per hour
    uint256 _tip =
      FixedPointMathLib.min(KEEPER_TIP * FixedPointMathLib.min(_elapsed, _DRIP_WINDOW) / _DRIP_WINDOW, _due);
    emit Dripped(_basket, _due - _tip);
    if (_tip != 0) {
      emit Tipped(_basket, msg.sender, _tip);
      SafeTransferLib.safeTransfer(Currency.unwrap(_QUOTE), msg.sender, _tip);
    }
    if (_due != _tip) poolManager.unlock(abi.encode(false, _basket, _due - _tip));
  }

  /// @inheritdoc IStarrSeatAuction
  function accrue(address _basket) external {
    if (msg.sender != HOOK) revert StarrSeatAuction_NotHook();
    (uint256 _due,) = _book(_basket);
    if (_due == 0) return;
    emit Dripped(_basket, _due);
    // The hook calls inside the PoolManager's unlock of the swap or liquidity change, so it settles there
    _donate(_basket, _due);
  }

  /// @inheritdoc IStarrSeatAuction
  function claimFees(Currency _currency, uint256 _amount) external {
    emit FeesClaimed(msg.sender, _currency, _amount);
    // The owner is always the caller, so the operator approval can never burn another account's claims
    poolManager.unlock(abi.encode(true, msg.sender, _currency, _amount));
  }

  /// @inheritdoc IStarrSeatAuction
  function manager(address _basket) external view returns (address _manager) {
    Term memory _current = _seats[_basket].term;
    if (block.timestamp < _current.end) _manager = _current.manager;
  }

  /// @inheritdoc IStarrSeatAuction
  function auction(address _basket) external view returns (Auction memory _open) {
    _open = _seats[_basket].auction;
  }

  /// @inheritdoc IStarrSeatAuction
  function term(address _basket) external view returns (Term memory _current) {
    _current = _seats[_basket].term;
  }

  /// @inheritdoc IStarrSeatAuction
  function lvrRent(address _basket) external view returns (uint256 _rent) {
    if (_seats[_basket].auction.end != 0) return _openingLvrRent[_basket];
    (uint160 _sqrtPriceX96,,,) = StateLibrary.getSlot0(poolManager, _poolKey(_basket).toId());
    _rent = _lvrRent(_basket, _sqrtPriceX96);
  }

  /// @inheritdoc IStarrSeatAuction
  function minRent(uint8 _notch) public view returns (uint256 _floor) {
    _floor = _minRent[_notch >= _NOTCHES ? _NOTCHES - 1 : _notch];
  }

  /// @notice A claim burns the owner's claims and pays it the tokens; a drip donates a basket's rent and pays for it
  /// @param _data Whether it is a claim, then the claim's owner, currency and amount, or the basket and its rent
  /// @return Empty bytes
  function _unlockCallback(bytes calldata _data) internal override returns (bytes memory) {
    if (abi.decode(_data, (bool))) {
      (, address _owner, Currency _currency, uint256 _amount) = abi.decode(_data, (bool, address, Currency, uint256));
      poolManager.burn(_owner, _currency.toId(), _amount);
      poolManager.take(_currency, _owner, _amount);
      return '';
    }
    (, address _basket, uint256 _rent) = abi.decode(_data, (bool, address, uint256));
    _donate(_basket, _rent);
    return '';
  }

  /// @notice Books a basket's rent owed since the last payout: the rent vested since then, and the carry's share of
  ///         that time. With liquidity in range it is paid out; with none, nobody earned it, so the vested rent joins
  ///         the carry and spreads over later payouts instead of going to the next liquidity in range
  /// @dev Uncapped, since between two payouts the liquidity in range is the liquidity that was in range while the
  ///      rent accrued: only swaps and liquidity changes move it, and the hook accrues before each
  /// @param _basket The basket
  /// @return _due The rent to pay out now, zero with nothing owed or no liquidity in range
  /// @return _elapsed The time since the last payout
  function _book(address _basket) internal returns (uint256 _due, uint256 _elapsed) {
    Seat storage _seat = _seats[_basket];
    _elapsed = block.timestamp - _seat.lastDrip;
    // Nothing vests within one timestamp, so a basket pays out at most once per block
    if (_elapsed == 0) return (0, 0);
    uint256 _rent = _seat.rent;
    uint256 _paid = _seat.rentPaid;
    uint256 _carried = _seat.carry;
    uint256 _fromRent;
    // A rent not yet paid out in full belongs to a settled term, over which it vests linearly
    if (_paid != _rent) {
      uint256 _elapsedInTerm = block.timestamp - (_seat.term.end - TERM_DURATION);
      _fromRent = _rent * FixedPointMathLib.min(_elapsedInTerm, TERM_DURATION) / TERM_DURATION - _paid;
    }
    // Rounded up so a small carry still drains
    uint256 _fromCarry = FixedPointMathLib.min(_carried, FixedPointMathLib.mulDivUp(_carried, _elapsed, TERM_DURATION));
    if (_fromRent + _fromCarry == 0) return (0, 0);

    _seat.rentPaid = _paid + _fromRent;
    _seat.lastDrip = uint40(block.timestamp);
    // Pool.donate reverts with no liquidity in range
    if (StateLibrary.getLiquidity(poolManager, _poolKey(_basket).toId()) == 0) {
      _seat.carry = _carried + _fromRent;
      return (0, 0);
    }
    _seat.carry = _carried - _fromCarry;
    _due = _fromRent + _fromCarry;
  }

  /// @notice Donates rent to a basket's in-range LPs and pays the PoolManager for it, inside an unlock
  /// @param _basket The basket
  /// @param _rent The rent, in currency1 units
  function _donate(address _basket, uint256 _rent) internal {
    poolManager.donate(_poolKey(_basket), 0, _rent, '');
    poolManager.sync(_QUOTE);
    SafeTransferLib.safeTransfer(Currency.unwrap(_QUOTE), address(poolManager), _rent);
    // A short delivery would leave this delta open and revert the whole unlock, the swapper's or LP's included
    if (poolManager.settle() != _rent) revert StarrSeatAuction_RentUnderpaid();
  }

  /// @notice A term's loss-versus-rebalancing of the pool's in-range liquidity, `sigma^2 * L * sqrtP / 4` per year
  /// @dev Milionis, Moallemi, Roughgarden and Zhang (2022). `L * sqrtP` is the virtual currency1 reserve, so the rent
  ///      is in currency1 units: every pool holds the basket as currency0, since the PoolManager only initializes
  ///      sorted keys. Both divisions round up, in favor of LPs
  /// @param _basket The basket
  /// @param _sqrtPriceX96 The pool's sqrt price, currency1 per currency0 in raw units, as a Q64.96
  /// @return _rent The rent, in currency1 units
  function _lvrRent(address _basket, uint160 _sqrtPriceX96) internal view returns (uint256 _rent) {
    (uint256 _sigma,) = _RISK_READER.basketSigma(_basket);
    uint256 _reserve1 = FixedPointMathLib.fullMulDivUp(
      StateLibrary.getLiquidity(poolManager, _poolKey(_basket).toId()), _sqrtPriceX96, 1 << 96
    );
    _rent = FixedPointMathLib.fullMulDivUp(_reserve1, _sigma * _sigma * TERM_DURATION, _LVR_DENOMINATOR);
  }

  /// @notice Derives a basket's pool key, the only one the hook initializes for it
  /// @param _basket The basket
  /// @return _key The key
  function _poolKey(address _basket) internal view returns (PoolKey memory _key) {
    _key = PoolKey({
      currency0: Currency.wrap(_basket),
      currency1: _QUOTE,
      fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
      tickSpacing: _TICK_SPACING,
      hooks: IHooks(HOOK)
    });
  }
}
