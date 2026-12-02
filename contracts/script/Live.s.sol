// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Script.sol';

import {PoolId} from '@uniswap/v4-core/src/types/PoolId.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {Deploy} from 'script/Deploy.sol';

/// @notice The live deploy on Robinhood Chain mainnet (4663) in one run: the stack, the ready days sampled with verified
/// round hints (at most `STARR_SEED_MAX_DAYS`, the keeper samples the rest), and the basket's first poke. Runbook:
/// docs/live.md
contract Live is Deploy {
  /// @notice Deploys, seeds and pokes from the broadcaster, then logs every address
  function run() external override {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();

    vm.startBroadcast();
    Deployment memory _d = _deploy(_p, _oracleParams, _fees, _seatConfig(_minRent));
    uint256 _days = _seed(_d.oracle, _p);
    _d.oracle.poke(address(_d.basket));
    vm.stopBroadcast();

    (uint8 _notch, bool _frozen) = _d.oracle.riskOf(address(_d.basket));
    console.log('oracle', address(_d.oracle));
    console.log('factory', address(_d.factory));
    console.log('hook', address(_d.hook));
    console.log('seat auction', address(_d.hook.SEATS()));
    console.log('basket', address(_d.basket));
    console.log('pool id');
    console.logBytes32(PoolId.unwrap(_d.hook.poolKeyOf(address(_d.basket)).toId()));
    console.log('days sampled / notch / frozen', _days, _notch, _frozen);
  }
}
