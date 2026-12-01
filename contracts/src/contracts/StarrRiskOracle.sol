// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrAccess} from 'interfaces/IStarrAccess.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';

/// @title StarrRiskOracle
/// @notice Grades baskets from sampled Chainlink feeds; this step holds the asset registry only
contract StarrRiskOracle is IRiskSampler {
  /// @notice A registered asset
  /// @param feed The token's Chainlink feed
  /// @param scale The factor `10 ** (18 - feed decimals)`, cached so sampling never reads `decimals`
  /// @param ddExempt True when exempt from distance to default
  struct AssetConfig {
    address feed;
    uint64 scale;
    bool ddExempt;
  }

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
  function sample(uint80[] calldata) external pure {
    revert('NOT_IMPLEMENTED');
  }

  /// @inheritdoc IRiskSampler
  function nextDay() external pure returns (uint40) {
    revert('NOT_IMPLEMENTED');
  }

  /// @inheritdoc IRiskSampler
  function lastDay() external pure returns (uint40) {
    revert('NOT_IMPLEMENTED');
  }

  /// @inheritdoc IRiskSampler
  function gridTime(uint40) external pure returns (uint256) {
    revert('NOT_IMPLEMENTED');
  }
}
