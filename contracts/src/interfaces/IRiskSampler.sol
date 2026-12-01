// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IStarrAccess} from 'interfaces/IStarrAccess.sol';

/// @title IRiskSampler
/// @notice Registers assets and samples their feeds once per grid day into EWMA moments
interface IRiskSampler is IStarrAccess {
  /*///////////////////////////////////////////////////////////////
                            STRUCTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Sampling state and EWMA moments of one feed, packed into two slots
  /// @param lastRound The last sampled round id
  /// @param samples The number of moment updates, n
  /// @param lastPrice The last sampled answer scaled to WAD, the reference for the next return
  /// @param variance The EWMA variance of returns in WAD, before bias correction
  /// @param covariance The EWMA covariance with market returns in WAD, before bias correction; unused for the market
  struct AssetState {
    uint80 lastRound;
    uint32 samples;
    uint128 lastPrice;
    uint128 variance;
    int128 covariance;
  }

  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when an asset is registered or updated
  /// @param _token The stock token
  /// @param _feed The token's Chainlink feed
  /// @param _ddExempt True when the token is exempt from distance to default
  event AssetSet(address indexed _token, address indexed _feed, bool _ddExempt);

  /// @notice Emitted when a grid day is sampled
  /// @param _day The day index since the Unix epoch
  event Sampled(uint40 indexed _day);

  /// @notice Emitted when a grid day is skipped as a market holiday
  /// @param _day The day index since the Unix epoch
  event DaySkipped(uint40 indexed _day);

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when changing the feed of an asset that has already been sampled
  /// @param _token The asset
  error StarrRiskOracle_FeedLocked(address _token);

  /// @notice Thrown when a feed already serves another token or is the market feed
  /// @param _feed The feed
  error StarrRiskOracle_FeedInUse(address _feed);

  /// @notice Thrown when the hint count is not one for the market plus one per asset
  /// @param _expected The required length
  /// @param _actual The given length
  error StarrRiskOracle_HintsLength(uint256 _expected, uint256 _actual);

  /// @notice Thrown when a hint is not the feed's last round at or before the grid time
  /// @param _feed The feed
  /// @param _hint The round id
  error StarrRiskOracle_InvalidHint(address _feed, uint80 _hint);

  /// @notice Thrown when no grid day is ready to sample
  error StarrRiskOracle_NoDayReady();

  /// @notice Thrown when lambda is not strictly between 0 and 1 WAD
  error StarrRiskOracle_InvalidParams();

  /*///////////////////////////////////////////////////////////////
                            LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Registers or updates an asset
  /// @dev Only the owner. A feed serves one token, cannot be the market feed and is locked once the asset is sampled
  /// @param _token The stock token
  /// @param _feed The token's Chainlink feed
  /// @param _ddExempt True to exempt the token from distance to default
  function setAsset(address _token, address _feed, bool _ddExempt) external;

  /// @notice Processes the next ready grid day, or skips it as a holiday
  /// @param _hints Round hints: the market feed first, then one per asset in registry order
  function sample(uint80[] calldata _hints) external;

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the grid day the next `sample` call processes
  /// @dev Before the first sample, the search starts at the current day index minus `seedDays` calendar days
  /// @return _day The day index since the Unix epoch
  function nextDay() external view returns (uint40 _day);

  /// @notice Returns the last processed grid day, sampled or skipped
  /// @return _day The day index since the Unix epoch
  function lastDay() external view returns (uint40 _day);

  /// @notice Returns the registered assets in registry order, which is the hint order after the market
  /// @return _tokens The stock tokens
  function assets() external view returns (address[] memory _tokens);

  /// @notice Returns an asset's Chainlink feed
  /// @param _token The stock token
  /// @return _feed The feed, zero when not registered
  function feedOf(address _token) external view returns (address _feed);

  /// @notice Returns a feed's sampling state
  /// @param _feed The feed
  /// @return _state The state
  function assetState(address _feed) external view returns (AssetState memory _state);

  /// @notice Returns the market feed's sampling state
  /// @return _state The state
  function marketState() external view returns (AssetState memory _state);

  /// @notice Returns an asset's bias-corrected variance, market beta and idiosyncratic variance
  /// @dev Zero before the asset's first counted return. The beta is zero while the market variance is zero, and the
  /// idiosyncratic variance is `max(0, variance - beta^2 * marketVariance)`
  /// @param _token The stock token
  /// @return _variance The EWMA variance of the asset's returns in WAD
  /// @return _beta The covariance over the market variance in WAD
  /// @return _idio The variance the market does not explain in WAD
  function moments(address _token) external view returns (uint256 _variance, int256 _beta, uint256 _idio);

  /// @notice Returns the market's bias-corrected EWMA variance
  /// @return _variance The variance in WAD, zero before the first counted market return
  function marketVariance() external view returns (uint256 _variance);

  /// @notice Returns a grid day's sample time, 21:05 UTC
  /// @param _day The day index since the Unix epoch
  /// @return _time The timestamp, `_day * 86400 + 75900`
  function gridTime(uint40 _day) external pure returns (uint256 _time);
}
