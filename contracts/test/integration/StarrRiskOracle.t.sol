// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Test.sol';

import {IntegrationBase} from 'test/integration/IntegrationBase.t.sol';

/// @notice Seeds the oracle from the real feed history and checks the measured moments
contract IntegrationStarrRiskOracle is IntegrationBase {
  /// @dev One test, one seed: every fork read hits the public RPC
  function test_Seed_MeasuresBetasAndKeepsRiskOfCheap() external {
    assertGe(_seed(), 100, 'sampled days');

    (, int256 _qqq,) = _oracle.moments(_config.tokens[0]);
    (, int256 _nvda,) = _oracle.moments(_config.tokens[1]);
    console.log('beta QQQ / NVDA (wad)', uint256(_qqq), uint256(_nvda));
    assertGe(_qqq, 1e18, 'beta QQQ below 1.0');
    // Nasdaq-100 betas to the S&P 500 run 1.1 to 1.3 over years, but a short EWMA window over a tech-led stretch
    // can pass 1.4 (1.41 on 2 Dec 2026); 1.6 still catches a wrong feed or a broken scale
    assertLe(_qqq, 1.6e18, 'beta QQQ above 1.6');
    assertGt(_nvda, 1e18, 'beta NVDA not above 1');

    _oracle.poke(address(_basket));
    _oracle.riskOf(address(_basket));
    uint256 _gas = gasleft();
    _oracle.riskOf(address(_basket));
    _gas -= gasleft();
    console.log('riskOf gas', _gas);
    assertLt(_gas, 5000);
  }
}
