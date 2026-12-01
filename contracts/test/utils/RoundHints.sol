// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';

/// @notice Finds the oracle's round hints by walking forward from the previous day's hint, so each day costs a few reads
library RoundHints {
  /// @notice The largest round with `updatedAt <= _time`, or 0 when the feed has none at or before `_time`
  /// @param _feed The feed
  /// @param _time The grid time
  /// @param _prev The hint found for an earlier time on the same feed, or 0 to start from the first round
  /// @return _hint The hint
  function find(IAggregatorV3 _feed, uint256 _time, uint80 _prev) internal view returns (uint80 _hint) {
    _hint = _prev == 0 ? (1 << 64) | 1 : _prev;
    if (!_exists(_feed, _hint, _time)) return 0;
    while (true) {
      // Rounds are contiguous inside a phase and `updatedAt` never decreases: gallop, then bisect
      uint80 _step = 1;
      while (_exists(_feed, _hint + _step, _time)) {
        _hint += _step;
        _step <<= 1;
      }
      while (_step > 1) {
        _step >>= 1;
        if (_exists(_feed, _hint + _step, _time)) _hint += _step;
      }
      // A new phase starts at aggregator round 1
      uint80 _next = (((_hint >> 64) + 1) << 64) | 1;
      if (!_exists(_feed, _next, _time)) return _hint;
      _hint = _next;
    }
  }

  function _exists(IAggregatorV3 _feed, uint80 _round, uint256 _time) private view returns (bool) {
    try _feed.getRoundData(_round) returns (uint80, int256, uint256, uint256 _updatedAt, uint80) {
      return _updatedAt != 0 && _updatedAt <= _time;
    } catch {
      return false;
    }
  }
}
