// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from 'forge-std/Test.sol';

import {Testnet} from 'script/Testnet.s.sol';

/// @notice Forks Robinhood Chain testnet (46630) through `ROBINHOOD_TESTNET_RPC_URL`, skipped without it, and checks
/// that each recorded periphery address has code and is bound to the recorded PoolManager
contract IntegrationTestnetPeriphery is Test, Testnet {
  DeploymentParams internal _p;

  function setUp() public override {
    super.setUp();
    string memory _rpc = vm.envOr('ROBINHOOD_TESTNET_RPC_URL', string(''));
    vm.skip(bytes(_rpc).length == 0);
    vm.createSelectFork(_rpc);
    assertEq(block.chainid, _TESTNET);
    _p = _deploymentParams[_TESTNET];
    // Phase A has not run in a clean checkout, so the PoolManager may be unset here; it is the mainnet one
    if (_p.poolManager == address(0)) _p.poolManager = _deploymentParams[_MAINNET].poolManager;
  }

  function test_Periphery_HasCode() external view {
    // Real sizes are 3.5k to 24.5k bytes; the floor only guards against an empty or wrong address
    assertGt(_p.poolManager.code.length, 20_000, 'poolManager');
    assertGt(_p.positionManager.code.length, 20_000, 'positionManager');
    assertGt(_p.universalRouter.code.length, 20_000, 'universalRouter');
    assertGt(_p.quoter.code.length, 5000, 'quoter');
    assertGt(_p.stateView.code.length, 3000, 'stateView');
    assertGt(_p.permit2.code.length, 9000, 'permit2');
  }

  function test_Periphery_PointsAtPoolManager() external view {
    assertEq(_readAddress(_p.positionManager, 'poolManager()'), _p.poolManager, 'positionManager');
    assertEq(_readAddress(_p.universalRouter, 'poolManager()'), _p.poolManager, 'universalRouter');
    assertEq(_readAddress(_p.quoter, 'poolManager()'), _p.poolManager, 'quoter');
    assertEq(_readAddress(_p.stateView, 'poolManager()'), _p.poolManager, 'stateView');
  }

  function test_Periphery_PullsThroughPermit2() external view {
    assertEq(_readAddress(_p.positionManager, 'permit2()'), _p.permit2, 'positionManager');
    // The router keeps Permit2 private: its runtime code embeds it as an immutable
    string memory _permit2 = vm.replace(vm.toString(abi.encodePacked(_p.permit2)), '0x', '');
    assertTrue(vm.contains(vm.toString(_p.universalRouter.code), _permit2), 'universalRouter');
  }

  function test_Permit2_IsCanonicalOnThisChain() external view {
    bytes32 _expected = keccak256(
      abi.encode(
        keccak256('EIP712Domain(string name,uint256 chainId,address verifyingContract)'),
        keccak256('Permit2'),
        block.chainid,
        _p.permit2
      )
    );
    (bool _ok, bytes memory _out) = _p.permit2.staticcall(abi.encodeWithSignature('DOMAIN_SEPARATOR()'));
    assertTrue(_ok);
    assertEq(abi.decode(_out, (bytes32)), _expected);
  }

  function _readAddress(address _target, string memory _signature) internal view returns (address) {
    (bool _ok, bytes memory _out) = _target.staticcall(abi.encodeWithSignature(_signature));
    assertTrue(_ok, _signature);
    return abi.decode(_out, (address));
  }
}
