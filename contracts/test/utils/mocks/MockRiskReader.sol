// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IRiskReader} from 'interfaces/IRiskReader.sol';

/// @notice Settable risk reader for hook tests; unset baskets read (11, true) like a never-poked basket
contract MockRiskReader is IRiskReader {
  struct Risk {
    uint8 notch;
    bool frozen;
    bool set;
  }

  mapping(address _basket => Risk _risk) internal _risks;

  function setRisk(address _basket, uint8 _notch, bool _frozen) external {
    _risks[_basket] = Risk(_notch, _frozen, true);
  }

  function riskOf(address _basket) external view returns (uint8 _notch, bool _frozen) {
    Risk memory _risk = _risks[_basket];
    return _risk.set ? (_risk.notch, _risk.frozen) : (11, true);
  }
}
