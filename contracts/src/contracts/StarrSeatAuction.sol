// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {SafeCallback} from '@uniswap/v4-periphery/src/base/SafeCallback.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeTransferLib} from 'solady/utils/SafeTransferLib.sol';

/// @title StarrSeatAuction
/// @notice Sells the pool's manager seat for a fixed term in an English auction paid in currency1
/// @dev No owner and no setters. Outbid amounts are pulled through `withdrawRefund`, and a sitting manager is
///      never cut off: bidding reopens only after the term ends. The winning rent stays in escrow and `drip`
///      donates it to in-range LPs as it vests, with the fee claims escrowed while no manager is seated
contract StarrSeatAuction is SafeCallback, IStarrSeatAuction {
  /// @notice Number of risk notches, 0 = A+ to 11 = D-
  uint256 internal constant _NOTCHES = 12;
  /// @notice Basis points denominator
  uint256 internal constant _BPS = 10_000;
  /// @notice Minimum raise over the high bid, in basis points
  uint256 internal constant _MIN_INCREMENT_BPS = 500;
  /// @notice Anti-sniping window: a bid closer than this to the end moves the end to now plus this
  uint40 internal constant _EXTENSION = 5 minutes;
  /// @notice Longest auction or term, so end times cannot overflow uint40
  uint40 internal constant _MAX_DURATION = 365 days;
  /// @notice The longest time one `drip` pays rent for, so liquidity added just before it captures at most this
  uint40 internal constant _DRIP_WINDOW = 1 hours;

  /// @inheritdoc IStarrSeatAuction
  uint24 public constant MANAGER_FEE_CAP = 500;

  /// @inheritdoc IStarrSeatAuction
  address public immutable HOOK;

  /// @inheritdoc IStarrSeatAuction
  uint40 public immutable AUCTION_DURATION;

  /// @inheritdoc IStarrSeatAuction
  uint40 public immutable TERM_DURATION;

  /// @notice The risk reader
  IRiskReader internal immutable _RISK_READER;
  /// @notice The graded basket
  address internal immutable _BASKET;
  /// @notice The bound pool's currency0
  Currency internal immutable _CURRENCY0;
  /// @notice The bound pool's currency1, the rent token
  Currency internal immutable _CURRENCY1;
  /// @notice The bound pool's fee
  uint24 internal immutable _FEE;
  /// @notice The bound pool's tick spacing
  int24 internal immutable _TICK_SPACING;

  /// @notice The bid floor per notch
  uint256[12] internal _minRent;

  /// @inheritdoc IStarrSeatAuction
  mapping(address _bidder => uint256 _amount) public refunds;

  /// @notice The open auction
  Auction internal _auction;
  /// @notice The current or last term
  Term internal _term;
  /// @notice The rent of the current or last term, in currency1 units
  uint256 internal _rent;
  /// @notice The part of `_rent` already donated
  uint256 internal _rentDonated;
  /// @notice Rent of earlier terms not yet donated
  uint256 internal _carry;
  /// @notice When a drip last donated anything
  uint40 internal _lastDrip;

  /// @notice Binds the auction to one pool and basket with an immutable config
  /// @param _poolManager The PoolManager
  /// @param _riskReader The risk reader
  /// @param _basket The graded basket
  /// @param _key The bound pool's key; its currency1 is the rent token
  /// @param _config The durations and the bid floor per notch
  constructor(
    IPoolManager _poolManager,
    IRiskReader _riskReader,
    address _basket,
    PoolKey memory _key,
    Config memory _config
  ) SafeCallback(_poolManager) {
    if (
      address(_poolManager) == address(0) || address(_riskReader) == address(0) || _basket == address(0)
        || address(_key.hooks) == address(0) || Currency.unwrap(_key.currency1) == address(0)
        || _config.auctionDuration == 0 || _config.termDuration == 0 || _config.auctionDuration > _MAX_DURATION
        || _config.termDuration > _MAX_DURATION || _config.minRent[0] == 0
    ) revert StarrSeatAuction_InvalidConfig();
    for (uint256 _i = 1; _i < _NOTCHES; ++_i) {
      if (_config.minRent[_i] < _config.minRent[_i - 1]) revert StarrSeatAuction_InvalidConfig();
    }

    HOOK = address(_key.hooks);
    AUCTION_DURATION = _config.auctionDuration;
    TERM_DURATION = _config.termDuration;
    _RISK_READER = _riskReader;
    _BASKET = _basket;
    _CURRENCY0 = _key.currency0;
    _CURRENCY1 = _key.currency1;
    _FEE = _key.fee;
    _TICK_SPACING = _key.tickSpacing;
    _minRent = _config.minRent;
  }

  /// @inheritdoc IStarrSeatAuction
  function bid(uint256 _amount) external {
    if (block.timestamp < _term.end) revert StarrSeatAuction_TermActive();
    (uint8 _notch, bool _frozen) = _RISK_READER.riskOf(_BASKET);
    if (_frozen) revert StarrSeatAuction_Frozen();

    Auction memory _previous = _auction;
    uint40 _end = _previous.end;
    uint256 _floor = minRent(_notch);
    if (_end == 0) {
      _end = uint40(block.timestamp) + AUCTION_DURATION;
    } else {
      if (block.timestamp >= _end) revert StarrSeatAuction_AuctionEnded();
      _floor = FixedPointMathLib.max(
        _floor, _previous.amount + FixedPointMathLib.mulDivUp(_previous.amount, _MIN_INCREMENT_BPS, _BPS)
      );
    }
    if (_amount < _floor) revert StarrSeatAuction_BidTooLow();

    if (_previous.bidder != address(0)) refunds[_previous.bidder] += _previous.amount;
    if (_end - block.timestamp < _EXTENSION) _end = uint40(block.timestamp) + _EXTENSION;
    _auction = Auction({bidder: msg.sender, end: _end, amount: _amount});
    emit BidPlaced(msg.sender, _amount, _end);

    SafeTransferLib.safeTransferFrom(Currency.unwrap(_CURRENCY1), msg.sender, address(this), _amount);
  }

  /// @inheritdoc IStarrSeatAuction
  function settle() external {
    Auction memory _winning = _auction;
    if (_winning.bidder == address(0)) revert StarrSeatAuction_NoAuction();
    if (block.timestamp < _winning.end) revert StarrSeatAuction_AuctionNotEnded();

    uint40 _termEnd = uint40(block.timestamp) + TERM_DURATION;
    _term = Term({manager: _winning.bidder, end: _termEnd});
    _carry += _rent - _rentDonated;
    _rent = _winning.amount;
    _rentDonated = 0;
    delete _auction;
    emit Settled(_winning.bidder, _winning.amount, _termEnd);
  }

  /// @inheritdoc IStarrSeatAuction
  function withdrawRefund() external {
    uint256 _amount = refunds[msg.sender];
    if (_amount == 0) return;
    refunds[msg.sender] = 0;
    emit RefundWithdrawn(msg.sender, _amount);

    SafeTransferLib.safeTransfer(Currency.unwrap(_CURRENCY1), msg.sender, _amount);
  }

  /// @inheritdoc IStarrSeatAuction
  function drip() external {
    Term memory _current = _term;
    uint256 _vested;
    if (_current.end != 0) {
      uint256 _elapsed = FixedPointMathLib.min(block.timestamp - (_current.end - TERM_DURATION), TERM_DURATION);
      _vested = _rent * _elapsed / TERM_DURATION;
    }
    uint256 _carried = _carry;
    // At most one window of the rent and the carry, rounded up so a small rent still drains; the rest stays due
    uint256 _window = FixedPointMathLib.min(block.timestamp - _lastDrip, _DRIP_WINDOW);
    uint256 _due = FixedPointMathLib.min(
      _carried + _vested - _rentDonated, FixedPointMathLib.mulDivUp(_rent + _carried, _window, TERM_DURATION)
    );
    uint256 _fee0 = poolManager.balanceOf(address(this), _CURRENCY0.toId());
    uint256 _fee1 = poolManager.balanceOf(address(this), _CURRENCY1.toId());
    // Pool.donate reverts with no liquidity in range, so everything stays in escrow for a later drip
    if (_due + _fee0 + _fee1 == 0 || StateLibrary.getLiquidity(poolManager, _poolKey().toId()) == 0) return;

    // The carry drains first
    uint256 _fromCarry = FixedPointMathLib.min(_carried, _due);
    _carry = _carried - _fromCarry;
    _rentDonated += _due - _fromCarry;
    _lastDrip = uint40(block.timestamp);
    emit Dripped(_fee0, _fee1 + _due);

    poolManager.unlock(abi.encode(false, _fee0, _fee1, _due));
  }

  /// @inheritdoc IStarrSeatAuction
  function claimFees(Currency _currency, uint256 _amount) external {
    emit FeesClaimed(msg.sender, _currency, _amount);
    // The owner is always the caller, so the operator approval can never burn another account's claims
    poolManager.unlock(abi.encode(true, msg.sender, _currency, _amount));
  }

  /// @inheritdoc IStarrSeatAuction
  function seat() external view returns (address _beneficiary, uint24 _rate) {
    Term memory _current = _term;
    if (block.timestamp < _current.end) return (_current.manager, MANAGER_FEE_CAP);
    return (address(this), MANAGER_FEE_CAP);
  }

  /// @inheritdoc IStarrSeatAuction
  function manager() external view returns (address _manager) {
    Term memory _current = _term;
    if (block.timestamp < _current.end) _manager = _current.manager;
  }

  /// @inheritdoc IStarrSeatAuction
  function auction() external view returns (Auction memory _open) {
    _open = _auction;
  }

  /// @inheritdoc IStarrSeatAuction
  function term() external view returns (Term memory _current) {
    _current = _term;
  }

  /// @inheritdoc IStarrSeatAuction
  function minRent(uint8 _notch) public view returns (uint256 _floor) {
    _floor = _minRent[_notch >= _NOTCHES ? _NOTCHES - 1 : _notch];
  }

  /// @notice A claim burns the owner's claims and pays it the tokens; a drip donates the escrowed claims and the due
  ///         rent, burns the claims and settles the rent
  /// @param _data Whether it is a claim, then the claim's owner, currency and amount, or the escrowed claims of
  ///        currency0 and currency1 and the due rent
  /// @return Empty bytes
  function _unlockCallback(bytes calldata _data) internal override returns (bytes memory) {
    if (abi.decode(_data, (bool))) {
      (, address _owner, Currency _currency, uint256 _amount) = abi.decode(_data, (bool, address, Currency, uint256));
      poolManager.burn(_owner, _currency.toId(), _amount);
      poolManager.take(_currency, _owner, _amount);
      return '';
    }
    (, uint256 _fee0, uint256 _fee1, uint256 _due) = abi.decode(_data, (bool, uint256, uint256, uint256));
    poolManager.donate(_poolKey(), _fee0, _fee1 + _due, '');
    if (_fee0 != 0) poolManager.burn(address(this), _CURRENCY0.toId(), _fee0);
    if (_fee1 != 0) poolManager.burn(address(this), _CURRENCY1.toId(), _fee1);
    if (_due != 0) {
      poolManager.sync(_CURRENCY1);
      SafeTransferLib.safeTransfer(Currency.unwrap(_CURRENCY1), address(poolManager), _due);
      poolManager.settle();
    }
    return '';
  }

  /// @notice Rebuilds the bound pool's key
  /// @return _key The key
  function _poolKey() internal view returns (PoolKey memory _key) {
    _key = PoolKey({
      currency0: _CURRENCY0, currency1: _CURRENCY1, fee: _FEE, tickSpacing: _TICK_SPACING, hooks: IHooks(HOOK)
    });
  }
}
