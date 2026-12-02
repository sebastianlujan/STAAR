// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';

/// @title IMirrorAggregator
/// @notice A testnet stand-in for a Chainlink proxy: one writer copies a mainnet feed's rounds with their ids
interface IMirrorAggregator is IAggregatorV3 {
  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when the writer appends rounds
  /// @param _firstId The first appended round id
  /// @param _lastId The last appended round id, the new latest
  event RoundsSet(uint80 _firstId, uint80 _lastId);

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when the caller is not the writer
  error MirrorAggregator_OnlyWriter();

  /// @notice Thrown when the writer is the zero address
  error MirrorAggregator_ZeroWriter();

  /// @notice Thrown when the round arrays differ in length
  error MirrorAggregator_LengthMismatch();

  /// @notice Thrown when a round id is not above the previous one
  /// @param _id The offending round id
  error MirrorAggregator_RoundNotIncreasing(uint80 _id);

  /// @notice Thrown when an update time is zero or earlier than the previous round of the same phase
  /// @param _id The offending round id
  error MirrorAggregator_InvalidUpdatedAt(uint80 _id);

  /// @notice Thrown when a round was never written, like the real proxy
  /// @param _id The requested round id
  error MirrorAggregator_UnknownRound(uint80 _id);

  /*///////////////////////////////////////////////////////////////
                            LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Appends rounds after the latest one, keeping the source feed's ids
  /// @param _ids The round ids, strictly increasing and above the latest
  /// @param _answers The answers
  /// @param _updatedAts The update times, nonzero and non-decreasing inside a phase
  function setRounds(uint80[] calldata _ids, int256[] calldata _answers, uint256[] calldata _updatedAts) external;

  /// @notice The only account that can append rounds
  /// @return _writer The writer
  function WRITER() external view returns (address _writer);

  /// @notice The feed's description, copied from the source feed
  /// @return _description The description
  function description() external view returns (string memory _description);

  /// @notice The first round ever written, so keepers know where the mirrored history starts
  /// @return _id The round id, zero before the first write
  function firstRoundId() external view returns (uint80 _id);

  /// @notice The latest round written
  /// @return _id The round id, zero before the first write
  function latestRoundId() external view returns (uint80 _id);
}
