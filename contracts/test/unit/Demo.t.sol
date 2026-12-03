// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from 'forge-std/Test.sol';
import {Demo} from 'script/Demo.s.sol';

contract UnitDemo is Test, Demo {
  function test_KeepDemoLegs_KeepsOnlyTheDemoBasketsListedLegs() external view {
    DeploymentParams memory _full = _deploymentParams[_FORK];
    DeploymentParams memory _p = _deploymentParams[_FORK];
    _keepDemoLegs(_p);
    // 16 listed legs plus the 3 Tech legs (NVDA among them) make the 19 assets the demo seeds
    assertEq(_p.listedTokens.length, 16);
    assertEq(_p.listedFeeds.length, 16);
    assertEq(_p.listedDdExempt.length, 16);
    for (uint256 _i; _i < _p.listedTokens.length; ++_i) {
      assertTrue(_isDemoLeg(_p.listedTokens[_i]));
      uint256 _j = _indexOf(_full.listedTokens, _p.listedTokens[_i]);
      assertEq(_p.listedFeeds[_i], _full.listedFeeds[_j]);
      assertEq(_p.listedDdExempt[_i], _full.listedDdExempt[_j]);
    }
    assertEq(_demoBaskets.length, 6);
    for (uint256 _i; _i < _demoBaskets.length; ++_i) {
      assertEq(_demoBaskets[_i].legs.length, _demoBaskets[_i].units.length);
      for (uint256 _j; _j < _demoBaskets[_i].legs.length; ++_j) {
        address _leg = _demoBaskets[_i].legs[_j];
        assertTrue(_indexOf(_p.tokens, _leg) < _p.tokens.length || _indexOf(_p.listedTokens, _leg) < 16, 'leg not kept');
      }
    }
  }

  /// @dev The index of `_token` in `_tokens`, or its length when absent
  function _indexOf(address[] memory _tokens, address _token) internal pure returns (uint256 _i) {
    while (_i < _tokens.length && _tokens[_i] != _token) ++_i;
  }
}
