// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IRiskGrader} from 'interfaces/IRiskGrader.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrAccess} from 'interfaces/IStarrAccess.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {IBasket} from 'interfaces/external/IBasket.sol';
import {IStockToken} from 'interfaces/external/IStockToken.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';

/// @title StarrRiskOracle
/// @notice Grades baskets from sampled Chainlink feeds; this step holds the registry and grid sampling
contract StarrRiskOracle is IRiskSampler, IRiskReader, IRiskGrader {
  /// @notice A registered asset
  /// @param feed The token's Chainlink feed
  /// @param scale The factor `10 ** (18 - feed decimals)`, cached so sampling never reads `decimals`
  /// @param ddExempt True when exempt from distance to default
  struct AssetConfig {
    address feed;
    uint64 scale;
    bool ddExempt;
  }

  /// @notice `e^0.5` in WAD: a price ratio at or above it is a return of at least +0.5
  uint256 internal constant _EXP_HALF = 1_648_721_270_700_128_146;
  /// @notice `e^-0.5` in WAD: a price ratio at or below it is a return of at most -0.5
  uint256 internal constant _EXP_NEG_HALF = 606_530_659_712_633_423;
  /// @notice Round 1 of phase 1, the earliest round a feed can have
  uint80 internal constant _FIRST_ROUND = (1 << 64) | 1;

  /// @notice The PRIIPs pt 52 summary risk indicator, 4 bits per cell, the cell of `(crm, mrm)` at bit `4 * (7 * (crm - 1) + mrm - 1)`
  uint256 internal constant _SRI = 0x766666676555557655555765433376543217654321;
  /// @notice The sample count below which a leg counts as short history
  uint32 internal constant _MIN_SAMPLES = 30;
  /// @notice Trading days per year, for annualizing
  uint256 internal constant _DAYS = 252;
  /// @notice The longest feed or stored grade age before the basket freezes
  uint256 internal constant _MAX_AGE = 25 hours;
  /// @notice The longest feed or stored grade age on Saturday, Sunday and Monday, when markets are closed
  uint256 internal constant _MAX_WEEKEND_AGE = 73 hours;
  /// @notice The gas a token flag read may burn before it counts as set
  uint256 internal constant _FLAG_GAS = 100_000;

  /// @inheritdoc IRiskGrader
  uint8 public constant ISSUER_CRM = 4;

  /// @inheritdoc IStarrAccess
  address public immutable OWNER;
  /// @notice The market factor feed
  address internal immutable _MARKET_FEED;
  /// @notice The market feed's `10 ** (18 - decimals)`
  uint256 internal immutable _MARKET_SCALE;
  /// @notice The EWMA decay factor, WAD
  uint256 internal immutable _LAMBDA;
  /// @notice `ln(_LAMBDA)`, cached for the bias correction
  int256 internal immutable _LN_LAMBDA;
  /// @notice The pending-upgrade delay, seconds
  uint40 internal immutable _HYSTERESIS;
  /// @notice Calendar days before today where the first sample starts
  uint40 internal immutable _SEED_DAYS;
  /// @notice The distance to default at or above which a basket is safe, WAD
  int256 internal immutable _DD_SAFE;
  /// @notice The distance to default below which a basket is in distress, WAD
  int256 internal immutable _DD_DISTRESS;

  /// @inheritdoc IStarrAccess
  bool public locked;
  /// @notice The last processed grid day; shares a slot with `locked`, and the reporter lands here later
  uint40 internal _lastDay;

  /// @notice The registered tokens, in registry order
  address[] internal _assets;
  /// @notice A token's registration
  mapping(address _token => AssetConfig _config) internal _configs;
  /// @notice The token a feed serves
  mapping(address _feed => address _token) internal _tokenOf;
  /// @notice A feed's sampling state
  mapping(address _feed => AssetState _state) internal _states;
  /// @notice The market feed's sampling state
  AssetState internal _market;
  /// @notice A basket's stored risk
  mapping(address _basket => Risk _risk) internal _risks;

  /// @notice Restricts a function to the owner
  modifier onlyOwner() {
    if (msg.sender != OWNER) revert StarrRiskOracle_OnlyOwner();
    _;
  }

  /// @notice Sets the owner, market feed and parameters
  /// @param _owner The only account that can call owner setters, until `lock`
  /// @param _marketFeed The market factor feed
  /// @param _params The oracle parameters
  constructor(address _owner, address _marketFeed, IStarrRiskOracle.Params memory _params) {
    if (_owner == address(0) || _marketFeed == address(0)) revert StarrRiskOracle_ZeroAddress();
    // 1 - lambda^n must stay positive for the bias correction
    if (_params.lambda == 0 || _params.lambda >= 1e18) revert StarrRiskOracle_InvalidParams();
    OWNER = _owner;
    _MARKET_FEED = _marketFeed;
    _MARKET_SCALE = 10 ** (18 - IAggregatorV3(_marketFeed).decimals());
    _LAMBDA = _params.lambda;
    _LN_LAMBDA = FixedPointMathLib.lnWad(int256(_params.lambda));
    _HYSTERESIS = _params.hysteresis;
    _SEED_DAYS = _params.seedDays;
    _DD_SAFE = _params.ddSafe;
    _DD_DISTRESS = _params.ddDistress;
  }

  /// @inheritdoc IStarrAccess
  function lock() external onlyOwner {
    if (locked) revert StarrRiskOracle_Locked();
    locked = true;
    emit Locked();
  }

  /// @inheritdoc IRiskSampler
  function setAsset(address _token, address _feed, bool _ddExempt) external onlyOwner {
    if (locked) revert StarrRiskOracle_Locked();
    if (_token == address(0) || _feed == address(0)) revert StarrRiskOracle_ZeroAddress();

    AssetConfig storage _config = _configs[_token];
    address _oldFeed = _config.feed;
    if (_feed != _oldFeed) {
      if (_feed == _MARKET_FEED || _tokenOf[_feed] != address(0)) revert StarrRiskOracle_FeedInUse(_feed);
      if (_oldFeed == address(0)) {
        _assets.push(_token);
      } else {
        // A sampled feed carries the asset's return history, so it cannot be swapped
        if (_states[_oldFeed].lastRound != 0) revert StarrRiskOracle_FeedLocked(_token);
        delete _tokenOf[_oldFeed];
      }
      _tokenOf[_feed] = _token;
      _config.feed = _feed;
      // shortcut: a feed above 18 decimals panics on underflow; add a custom error if one is ever listed
      _config.scale = uint64(10 ** (18 - IAggregatorV3(_feed).decimals()));
    }
    _config.ddExempt = _ddExempt;
    emit AssetSet(_token, _feed, _ddExempt);
  }

  /// @inheritdoc IRiskSampler
  function sample(uint80[] calldata _hints) external {
    uint40 _day = _next();
    address[] memory _tokens = _assets;
    if (_hints.length != _tokens.length + 1) revert StarrRiskOracle_HintsLength(_tokens.length + 1, _hints.length);
    // The cursor moves on every outcome, so a day can never be sampled twice
    _lastDay = _day;

    uint256 _time = gridTime(_day);
    uint256 _price = _read(_MARKET_FEED, _hints[0], _time, _market.lastRound, _MARKET_SCALE);
    // No new market round (holiday), or no round yet: nothing to sample
    if (_price == 0 || _hints[0] == _market.lastRound) {
      emit DaySkipped(_day);
      return;
    }
    // The market passes a zero market return, so its covariance slot stays 0
    (int256 _marketReturn, bool _marketOk) = _advance(_market, _hints[0], _price, true, 0);
    for (uint256 _i; _i < _tokens.length; ++_i) {
      AssetConfig memory _config = _configs[_tokens[_i]];
      AssetState storage _state = _states[_config.feed];
      _price = _read(_config.feed, _hints[_i + 1], _time, _state.lastRound, _config.scale);
      if (_price != 0) _advance(_state, _hints[_i + 1], _price, _marketOk, _marketReturn);
    }
    emit Sampled(_day);
  }

  /// @inheritdoc IRiskGrader
  function poke(address _basket) external {
    (address[] memory _tokens, uint256[] memory _units) = _legsOf(_basket);
    (uint256 _sigma,) = _sigmaOf(_tokens, _units);
    bool _frozen = _isFrozen(_tokens);
    uint8 _notch = _store(_basket, _notchOf(_sigma, _adjustment(_tokens)), _frozen);
    emit Poked(_basket, _notch, _frozen, _sigma);
  }

  /// @inheritdoc IRiskReader
  function riskOf(address _basket) external view returns (uint8 _notch, bool _frozen) {
    Risk memory _risk = _risks[_basket];
    if (_risk.notchPlusOne == 0) return (11, true);
    // A grade nobody refreshes fails closed, like a stale feed
    return (_risk.notchPlusOne - 1, _risk.frozen || block.timestamp - _risk.pokedAt > _maxAge());
  }

  /// @inheritdoc IRiskSampler
  function assets() external view returns (address[] memory _tokens) {
    return _assets;
  }

  /// @inheritdoc IRiskSampler
  function feedOf(address _token) external view returns (address _feed) {
    return _configs[_token].feed;
  }

  /// @inheritdoc IRiskSampler
  function assetState(address _feed) external view returns (AssetState memory _state) {
    return _states[_feed];
  }

  /// @inheritdoc IRiskSampler
  function marketState() external view returns (AssetState memory _state) {
    return _market;
  }

  /// @inheritdoc IRiskSampler
  function nextDay() external view returns (uint40 _day) {
    return _next();
  }

  /// @inheritdoc IRiskSampler
  function lastDay() external view returns (uint40 _day) {
    return _lastDay;
  }

  /// @inheritdoc IRiskGrader
  function sri(uint8 _mrm, uint8 _crm) external pure returns (uint8 _sri) {
    if (_mrm == 0 || _mrm > 7 || _crm == 0 || _crm > 6) revert StarrRiskOracle_InvalidClass();
    return uint8((_SRI >> (4 * (7 * (_crm - 1) + _mrm - 1))) & 0xf);
  }

  /// @inheritdoc IRiskSampler
  function moments(address _token) public view returns (uint256 _variance, int256 _beta, uint256 _idio) {
    AssetState memory _state = _states[_configs[_token].feed];
    uint256 _weight = _weightOf(_state.samples);
    if (_weight == 0) return (0, 0, 0);
    _variance = FixedPointMathLib.divWad(_state.variance, _weight);
    int256 _covariance = FixedPointMathLib.sDivWad(_state.covariance, int256(_weight));
    (_beta, _idio) = _split(_variance, _covariance, marketVariance());
  }

  /// @inheritdoc IRiskGrader
  function basketSigma(address _basket) public view returns (uint256 _sigma, int256 _beta) {
    (address[] memory _tokens, uint256[] memory _units) = _legsOf(_basket);
    for (uint256 _i; _i < _tokens.length; ++_i) {
      if (_configs[_tokens[_i]].feed == address(0)) revert StarrRiskOracle_UnknownAsset(_tokens[_i]);
    }
    return _sigmaOf(_tokens, _units);
  }

  /// @inheritdoc IRiskSampler
  function marketVariance() public view returns (uint256 _variance) {
    uint256 _weight = _weightOf(_market.samples);
    return _weight == 0 ? 0 : FixedPointMathLib.divWad(_market.variance, _weight);
  }

  /// @inheritdoc IRiskSampler
  function gridTime(uint40 _day) public pure returns (uint256 _time) {
    return uint256(_day) * 1 days + 75_900;
  }

  /// @notice Moves a feed's reference to a sampled round and counts a usable return
  /// @param _state The feed's state
  /// @param _hint The sampled round
  /// @param _price The sampled WAD price
  /// @param _marketOk False when the market return of the day is unusable, so no joint return exists
  /// @param _marketReturn The market's log return of the day in WAD, for the covariance
  /// @return _return The log return in WAD
  /// @return _ok True when the return is usable
  function _advance(
    AssetState storage _state,
    uint80 _hint,
    uint256 _price,
    bool _marketOk,
    int256 _marketReturn
  ) internal returns (int256 _return, bool _ok) {
    uint256 _last = _state.lastPrice;
    // The first sample only sets the reference. The ratio is checked before lnWad: it equals |r| < 0.5
    // and never reaches ln(0)
    if (_last != 0) {
      uint256 _ratio = FixedPointMathLib.divWad(_price, _last);
      _ok = _ratio < _EXP_HALF && _ratio > _EXP_NEG_HALF;
      if (_ok) _return = FixedPointMathLib.lnWad(int256(_ratio));
    }
    // A dropped return still moves the reference
    _state.lastRound = _hint;
    _state.lastPrice = SafeCastLib.toUint128(_price);
    // Moments move only on a joint-valid day, so every series keeps the same weights as its count
    if (_ok && _marketOk) {
      ++_state.samples;
      _state.variance = SafeCastLib.toUint128(
        uint256(_ewma(int256(uint256(_state.variance)), FixedPointMathLib.sMulWad(_return, _return)))
      );
      _state.covariance =
        SafeCastLib.toInt128(_ewma(_state.covariance, FixedPointMathLib.sMulWad(_return, _marketReturn)));
    }
  }

  /// @notice Applies a candidate notch to a basket's stored risk with the upgrade delay
  /// @dev A worse or equal notch applies at once and clears the pending upgrade; a better one waits `_HYSTERESIS`
  /// @param _basket The basket
  /// @param _target The notch the current data gives
  /// @param _frozen True when the basket is frozen
  /// @return _applied The notch in force after the update
  function _store(address _basket, uint8 _target, bool _frozen) internal returns (uint8 _applied) {
    Risk memory _risk = _risks[_basket];
    _risk.frozen = _frozen;
    _risk.pokedAt = uint40(block.timestamp);
    if (_risk.notchPlusOne == 0 || _target >= _risk.notchPlusOne - 1) {
      _risk.notchPlusOne = _target + 1;
      _risk.pendingSince = 0;
    } else {
      if (_risk.pendingSince == 0) {
        _risk.pendingNotch = _target;
        _risk.pendingSince = uint40(block.timestamp);
      } else if (_target > _risk.pendingNotch) {
        // Only the worst candidate since the upgrade started may apply
        _risk.pendingNotch = _target;
      }
      if (block.timestamp - _risk.pendingSince >= _HYSTERESIS) {
        _risk.notchPlusOne = _risk.pendingNotch + 1;
        _risk.pendingSince = 0;
      }
    }
    _risks[_basket] = _risk;
    return _risk.notchPlusOne - 1;
  }

  /// @notice Blends an observation into an EWMA, `lambda * old + (1 - lambda) * x`
  /// @param _old The previous value in WAD
  /// @param _x The observation in WAD
  /// @return _blended The new value in WAD
  function _ewma(int256 _old, int256 _x) internal view returns (int256 _blended) {
    return FixedPointMathLib.sMulWad(int256(_LAMBDA), _old) + FixedPointMathLib.sMulWad(1e18 - int256(_LAMBDA), _x);
  }

  /// @notice Returns the bias-correction divisor `1 - lambda^n`, zero when no return was counted
  /// @param _n The number of counted returns
  /// @return _weight The sum of the EWMA weights after `n` updates, in WAD
  function _weightOf(uint32 _n) internal view returns (uint256 _weight) {
    if (_n == 0) return 0;
    return uint256(1e18 - FixedPointMathLib.expWad(int256(uint256(_n)) * _LN_LAMBDA));
  }

  /// @notice Returns the next weekday to process, and reverts while its grid time is in the future
  /// @return _day The day index since the Unix epoch
  function _next() internal view returns (uint40 _day) {
    _day = _lastDay;
    _day = _weekdayFrom(_day == 0 ? uint40(block.timestamp / 1 days) - _SEED_DAYS : _day + 1);
    if (gridTime(_day) > block.timestamp) revert StarrRiskOracle_NoDayReady();
  }

  /// @notice Verifies a round hint and returns the WAD price it proves at the grid time
  /// @param _feed The feed
  /// @param _hint The round id, zero when the feed has no round at or before the grid time
  /// @param _time The grid time
  /// @param _floor The feed's last sampled round, which the hint cannot precede
  /// @param _scale The feed's `10 ** (18 - decimals)`
  /// @return _price The price in WAD, zero when the hint is zero
  function _read(
    address _feed,
    uint80 _hint,
    uint256 _time,
    uint80 _floor,
    uint256 _scale
  ) internal view returns (uint256 _price) {
    if (_hint == 0) {
      // Zero is only provable by the feed's first round being missing or later than the grid time
      (, uint256 _first) = _round(_feed, _FIRST_ROUND);
      if (_first != 0 && _first <= _time) revert StarrRiskOracle_InvalidHint(_feed, _hint);
      return 0;
    }
    (int256 _answer, uint256 _at) = _round(_feed, _hint);
    if (_at == 0 || _at > _time || _answer <= 0 || _hint < _floor) revert StarrRiskOracle_InvalidHint(_feed, _hint);

    // The round after the hint must come later than the grid time, or not exist
    (, uint256 _following) = _round(_feed, _hint + 1);
    if (_following == 0) {
      (uint80 _latest,,,,) = IAggregatorV3(_feed).latestRoundData();
      if (_latest > _hint) {
        // Phase boundary: the next round is round 1 of the next phase, `((phase + 1) << 64) | 1`
        (, _following) = _round(_feed, (_hint | type(uint64).max) + 2);
        if (_following == 0) revert StarrRiskOracle_InvalidHint(_feed, _hint);
      }
    }
    if (_following != 0 && _following <= _time) revert StarrRiskOracle_InvalidHint(_feed, _hint);
    return uint256(_answer) * _scale;
  }

  /// @notice Reads a round, treating a revert or an empty round as missing
  /// @param _feed The feed
  /// @param _id The round id
  /// @return _answer The answer, zero when missing
  /// @return _updatedAt The update time, zero when missing
  function _round(address _feed, uint80 _id) internal view returns (int256 _answer, uint256 _updatedAt) {
    try IAggregatorV3(_feed).getRoundData(_id) returns (uint80, int256 _a, uint256, uint256 _u, uint80) {
      return (_a, _u);
    } catch {}
  }

  /// @notice Reads a basket's legs and rejects empty or mismatched arrays
  /// @param _basket The basket
  /// @return _tokens The basket's tokens
  /// @return _units The units held of each token
  function _legsOf(address _basket) internal view returns (address[] memory _tokens, uint256[] memory _units) {
    (_tokens, _units) = IBasket(_basket).legs();
    if (_tokens.length == 0 || _tokens.length != _units.length) revert StarrRiskOracle_InvalidBasket();
  }

  /// @notice Computes a basket's volatility and beta; an unregistered leg weighs nothing
  /// @param _tokens The basket's tokens
  /// @param _units The units held of each token
  /// @return _sigma The annualized basket volatility in WAD
  /// @return _beta The value-weighted basket beta in WAD
  function _sigmaOf(
    address[] memory _tokens,
    uint256[] memory _units
  ) internal view returns (uint256 _sigma, int256 _beta) {
    uint256[] memory _values = new uint256[](_tokens.length);
    uint256 _total;
    for (uint256 _i; _i < _tokens.length; ++_i) {
      _values[_i] = _units[_i] * _states[_configs[_tokens[_i]].feed].lastPrice;
      _total += _values[_i];
    }
    // No priced leg yet, so there is nothing to weigh
    if (_total == 0) return (0, 0);

    uint256 _idioSum;
    for (uint256 _i; _i < _tokens.length; ++_i) {
      (, int256 _legBeta, uint256 _idio) = moments(_tokens[_i]);
      uint256 _weight = FixedPointMathLib.divWad(_values[_i], _total);
      _beta += FixedPointMathLib.sMulWad(int256(_weight), _legBeta);
      _idioSum += FixedPointMathLib.mulWad(FixedPointMathLib.mulWad(_weight, _weight), _idio);
    }
    uint256 _market2 = FixedPointMathLib.mulWad(uint256(FixedPointMathLib.sMulWad(_beta, _beta)), marketVariance());
    return (FixedPointMathLib.sqrtWad(_DAYS * (_market2 + _idioSum)), _beta);
  }

  /// @notice Returns whether a basket's grade cannot be trusted right now
  /// @dev Fails closed: an unregistered or unsampled leg, a paused or unreadable token, a stale feed, lagging sampling
  /// @param _tokens The basket's tokens
  /// @return _frozen True when any freeze condition holds
  function _isFrozen(address[] memory _tokens) internal view returns (bool _frozen) {
    if (_market.samples == 0) return true;
    // Frozen once a second ready day has passed unsampled; one pending day is the normal keeper lag
    if (gridTime(_weekdayFrom(_weekdayFrom(_lastDay + 1) + 1)) <= block.timestamp) return true;
    uint256 _age = _maxAge();
    // A stopped market feed makes `sample` skip every day as a holiday, so it freezes like a stale leg
    try IAggregatorV3(_MARKET_FEED).latestRoundData() returns (uint80, int256, uint256, uint256 _updatedAt, uint80) {
      if (_updatedAt + _age < block.timestamp) return true;
    } catch {
      return true;
    }
    for (uint256 _i; _i < _tokens.length; ++_i) {
      address _feed = _configs[_tokens[_i]].feed;
      if (_feed == address(0) || _states[_feed].samples == 0) return true;
      if (
        _flagged(_tokens[_i], IStockToken.paused.selector) || _flagged(_tokens[_i], IStockToken.oraclePaused.selector)
      ) {
        return true;
      }
      try IAggregatorV3(_feed).latestRoundData() returns (uint80, int256, uint256, uint256 _updatedAt, uint80) {
        if (_updatedAt + _age < block.timestamp) return true;
      } catch {
        return true;
      }
    }
  }

  /// @notice Returns the longest age a feed or a stored grade may reach before the basket freezes
  /// @return _age 73 hours on Saturday, Sunday and Monday, when markets are closed, else 25 hours
  function _maxAge() internal view returns (uint256 _age) {
    // (d + 4) % 7 is 6 on Saturday, 0 on Sunday and 1 on Monday
    uint256 _dow = (block.timestamp / 1 days + 4) % 7;
    return _dow == 6 || _dow == 0 || _dow == 1 ? _MAX_WEEKEND_AGE : _MAX_AGE;
  }

  /// @notice Reads a token's boolean flag, counting a failure or malformed answer as set
  /// @dev Raw staticcall so a gas-burning or garbage-returning token freezes instead of reverting the poke
  /// @param _token The token
  /// @param _selector The flag getter
  /// @return _set True when the flag is nonzero, the call failed, or it returned under 32 bytes
  function _flagged(address _token, bytes4 _selector) internal view returns (bool _set) {
    uint256 _gas = _FLAG_GAS;
    assembly ('memory-safe') {
      mstore(0, _selector)
      _set := 1
      if staticcall(_gas, _token, 0, 4, 0, 0) {
        if iszero(lt(returndatasize(), 32)) {
          returndatacopy(0, 0, 32)
          _set := gt(mload(0), 0)
        }
      }
    }
  }

  /// @notice Returns the notch adjustment of a basket's legs, positive is worse
  /// @dev The distance-to-default term is zero until the fundamentals land
  /// @param _tokens The basket's tokens
  /// @return _adjust +1 when any leg has fewer than 30 samples
  function _adjustment(address[] memory _tokens) internal view returns (int256 _adjust) {
    for (uint256 _i; _i < _tokens.length; ++_i) {
      if (_states[_configs[_tokens[_i]].feed].samples < _MIN_SAMPLES) return 1;
    }
  }

  /// @notice Returns the first weekday at or after a day
  /// @param _day The day index since the Unix epoch
  /// @return _weekday The day itself, or the Monday after a weekend
  function _weekdayFrom(uint40 _day) internal pure returns (uint40 _weekday) {
    // (d + 4) % 7 is 0 on Sunday and 6 on Saturday
    uint40 _dow = (_day + 4) % 7;
    return _dow == 6 ? _day + 2 : _dow == 0 ? _day + 1 : _day;
  }

  /// @notice Splits an asset's variance into its market part and the idiosyncratic rest
  /// @param _variance The asset's corrected variance in WAD
  /// @param _covariance The asset's corrected covariance with the market in WAD
  /// @param _marketVariance The market's corrected variance in WAD
  /// @return _beta `cov / varM`, zero when `varM` is zero (then the market explains nothing)
  /// @return _idio `max(0, var - beta^2 * varM)`; floored because the two series are corrected by different counts
  function _split(
    uint256 _variance,
    int256 _covariance,
    uint256 _marketVariance
  ) internal pure returns (int256 _beta, uint256 _idio) {
    if (_marketVariance == 0) return (0, _variance);
    _beta = FixedPointMathLib.sDivWad(_covariance, int256(_marketVariance));
    uint256 _explained = FixedPointMathLib.mulWad(uint256(FixedPointMathLib.sMulWad(_beta, _beta)), _marketVariance);
    return (_beta, FixedPointMathLib.zeroFloorSub(_variance, _explained));
  }

  /// @notice Maps a volatility and an adjustment to a notch
  /// @param _sigma The annualized volatility in WAD
  /// @param _adjust The notch adjustment, positive is worse; clamped to [-1, 1]
  /// @return _notch The notch, clamped to [0, 11]
  function _notchOf(uint256 _sigma, int256 _adjust) internal pure returns (uint8 _notch) {
    // Edges belong to the higher band
    int256 _base = _sigma < 0.12e18 ? int256(1) : _sigma < 0.2e18 ? int256(4) : _sigma < 0.3e18 ? int256(7) : int256(10);
    int256 _total = _base + FixedPointMathLib.clamp(_adjust, -1, 1);
    return uint8(uint256(FixedPointMathLib.clamp(_total, 0, 11)));
  }
}
