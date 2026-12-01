// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';

/// @notice Chainlink proxy mock with phased round ids, `(phase << 64) | aggregatorRound`
contract MockAggregator is IAggregatorV3 {
  struct Round {
    int256 answer;
    uint256 updatedAt;
  }

  uint8 internal immutable _DECIMALS;
  uint80 public latestId;
  mapping(uint80 _id => Round _round) internal _rounds;

  constructor(uint8 _decimals) {
    _DECIMALS = _decimals;
  }

  function decimals() external view returns (uint8) {
    return _DECIMALS;
  }

  function setRound(uint80 _id, int256 _answer, uint256 _updatedAt) external {
    _rounds[_id] = Round(_answer, _updatedAt);
    if (_id > latestId) latestId = _id;
  }

  function roundId(uint16 _phase, uint64 _round) external pure returns (uint80 _id) {
    return (uint80(_phase) << 64) | _round;
  }

  function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
    return getRoundData(latestId);
  }

  function getRoundData(uint80 _id) public view returns (uint80, int256, uint256, uint256, uint80) {
    Round memory _r = _rounds[_id];
    // Like the real proxy, unknown rounds revert
    require(_r.updatedAt != 0, 'No data present');
    return (_id, _r.answer, _r.updatedAt, _r.updatedAt, _id);
  }
}
