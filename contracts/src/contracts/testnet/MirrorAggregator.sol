// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IMirrorAggregator} from 'interfaces/IMirrorAggregator.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';

/// @title MirrorAggregator
/// @notice Serves a mainnet Chainlink feed's rounds on a testnet that has no Chainlink, with the same round ids
/// @dev Testnet only: the data is real, but one key writes it, so it is as trusted as that key
contract MirrorAggregator is IMirrorAggregator {
  /// @notice A stored round, packed into one slot
  /// @param answer The answer
  /// @param updatedAt The update time
  struct Round {
    int192 answer;
    uint64 updatedAt;
  }

  /// @inheritdoc IMirrorAggregator
  address public immutable WRITER;
  /// @notice The answer's decimals
  uint8 internal immutable _DECIMALS;

  /// @inheritdoc IMirrorAggregator
  string public description;
  /// @inheritdoc IMirrorAggregator
  uint80 public firstRoundId;
  /// @inheritdoc IMirrorAggregator
  uint80 public latestRoundId;
  /// @notice The written rounds by id
  mapping(uint80 _id => Round _round) internal _rounds;

  /// @notice Sets the writer, decimals and description once
  /// @param _writer The only account that can append rounds
  /// @param _decimals The source feed's decimals
  /// @param _description The source feed's description
  constructor(address _writer, uint8 _decimals, string memory _description) {
    if (_writer == address(0)) revert MirrorAggregator_ZeroWriter();
    WRITER = _writer;
    _DECIMALS = _decimals;
    description = _description;
  }

  /// @inheritdoc IMirrorAggregator
  function setRounds(uint80[] calldata _ids, int256[] calldata _answers, uint256[] calldata _updatedAts) external {
    if (msg.sender != WRITER) revert MirrorAggregator_OnlyWriter();
    if (_ids.length != _answers.length || _ids.length != _updatedAts.length) revert MirrorAggregator_LengthMismatch();
    if (_ids.length == 0) return;

    uint80 _last = latestRoundId;
    uint256 _lastAt = _rounds[_last].updatedAt;
    for (uint256 _i; _i < _ids.length; ++_i) {
      uint80 _id = _ids[_i];
      if (_id <= _last) revert MirrorAggregator_RoundNotIncreasing(_id);
      // Real feeds overlap at a phase change: a new phase's first round can predate the old phase's last
      bool _samePhase = _id >> 64 == _last >> 64;
      if (_updatedAts[_i] == 0 || (_samePhase && _updatedAts[_i] < _lastAt)) {
        revert MirrorAggregator_InvalidUpdatedAt(_id);
      }
      _rounds[_id] = Round(SafeCastLib.toInt192(_answers[_i]), SafeCastLib.toUint64(_updatedAts[_i]));
      _last = _id;
      _lastAt = _updatedAts[_i];
    }
    if (firstRoundId == 0) firstRoundId = _ids[0];
    latestRoundId = _last;
    emit RoundsSet(_ids[0], _last);
  }

  /// @inheritdoc IAggregatorV3
  function decimals() external view returns (uint8 _decimals) {
    return _DECIMALS;
  }

  /// @inheritdoc IAggregatorV3
  function latestRoundData()
    external
    view
    returns (uint80 _roundId, int256 _answer, uint256 _startedAt, uint256 _updatedAt, uint80 _answeredInRound)
  {
    return getRoundData(latestRoundId);
  }

  /// @inheritdoc IAggregatorV3
  function getRoundData(uint80 _id)
    public
    view
    returns (uint80 _roundId, int256 _answer, uint256 _startedAt, uint256 _updatedAt, uint80 _answeredInRound)
  {
    Round memory _round = _rounds[_id];
    if (_round.updatedAt == 0) revert MirrorAggregator_UnknownRound(_id);
    return (_id, _round.answer, _round.updatedAt, _round.updatedAt, _id);
  }
}
