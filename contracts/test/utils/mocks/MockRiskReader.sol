// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IRiskReader} from 'interfaces/IRiskReader.sol';

/// @notice Settable risk reader for hook tests; unset baskets read (11, true) like a never-poked basket. Holds each
///         leg's feed like the oracle, for the factory and the hook's NAV, and records when each basket was poked
contract MockRiskReader is IRiskReader {
  struct Risk {
    uint8 notch;
    bool frozen;
    bool set;
  }

  mapping(address _basket => Risk _risk) internal _risks;
  mapping(address _token => address _feed) public feedOf;
  mapping(address _basket => uint256 _pokedAt) public pokedAt;
  mapping(address _basket => uint256 _sigma) internal _sigmas;

  function setFeed(address _token, address _feed) external {
    feedOf[_token] = _feed;
  }

  function setRisk(address _basket, uint8 _notch, bool _frozen) external {
    _risks[_basket] = Risk(_notch, _frozen, true);
  }

  /// @dev Unset baskets read zero, so the LVR rent is zero and bids floor at `minRent`
  function setSigma(address _basket, uint256 _sigma) external {
    _sigmas[_basket] = _sigma;
  }

  function poke(address _basket) external {
    pokedAt[_basket] = block.timestamp;
  }

  /// @dev Locked like a deployed oracle, so the factory accepts it
  function locked() external pure returns (bool) {
    return true;
  }

  function riskOf(address _basket) external view returns (uint8 _notch, bool _frozen) {
    Risk memory _risk = _risks[_basket];
    return _risk.set ? (_risk.notch, _risk.frozen) : (11, true);
  }

  function basketSigma(address _basket) external view returns (uint256 _sigma, int256 _beta) {
    return (_sigmas[_basket], 0);
  }
}
