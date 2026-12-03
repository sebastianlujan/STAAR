// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IntegrationTestnet} from 'test/integration/Testnet.t.sol';

import {Demo} from 'script/Demo.s.sol';
import {Deploy} from 'script/Deploy.sol';
import {Smoke} from 'script/Smoke.s.sol';
import {Testnet} from 'script/Testnet.s.sol';

/// @notice Forks Robinhood Chain testnet (46630), deploys and seeds like `IntegrationTestnet`, then runs `Smoke.smoke()`
/// against the real periphery: funding from the faucets, no anvil RPCs, the bid only simulated
contract IntegrationTestnetSmoke is IntegrationTestnet, Smoke {
  function setUp() public override(IntegrationTestnet, Demo) {
    IntegrationTestnet.setUp();
    Demo.setUp();
  }

  function test_Smoke_RunsEveryFlowOnTheSeededPool() external {
    (DeploymentParams memory _p, Deployment memory _d) = _deployGraded();
    _seedLiquidity(_p, _d.hook, address(_d.basket), address(this));
    vm.setEnv('DEMO_HOOK', vm.toString(address(_d.hook)));
    vm.setEnv('DEMO_BASKET', vm.toString(address(_d.basket)));
    this.smoke();
  }

  function _create2Deployer() internal view override(Deploy, IntegrationTestnet) returns (address) {
    return IntegrationTestnet._create2Deployer();
  }

  /// @dev Unused: the test deploys through `_deployGraded`
  function run() external override(Deploy, Testnet) {}
}
