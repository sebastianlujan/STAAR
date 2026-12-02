// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Script.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';

import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IStarrBasketFactory} from 'interfaces/IStarrBasketFactory.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {Deploy} from 'script/Deploy.sol';

/// @notice Keeps every grade fresh and every rent moving: samples each ready day with verified round hints, then
/// drips every factory basket, which pokes its grade and tips the caller out of any rent due. The hook comes from
/// `STARR_HOOK`; the oracle, the seat and the factory are read from it.
///
/// Live: run it hourly, since grades freeze 25 hours after their last poke (73 on weekends) and one drip tips at most
/// one hour since the last payout. Swaps and liquidity changes pay out the rent accrued before them, so the drip only
/// flushes an idle pool's rent. Use a Foundry keystore account (`cast wallet import keeper --interactive`) holding
/// gas, and an archive RPC, because the round hints read feed rounds back to the last sampled day. A crontab line:
///   0 * * * * cd /srv/starr/contracts && STARR_HOOK=0x... pnpm keeper --rpc-url "$ARCHIVE_RPC" --account keeper
///     --password-file /srv/starr/keeper.pass >> /var/log/starr-keeper.log 2>&1
/// On the demo's fork: STARR_HOOK=$DEMO_HOOK pnpm keeper --rpc-url http://127.0.0.1:8545 --unlocked
///   --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
contract Keeper is Deploy {
  /// @notice Samples the ready days and drips every factory basket from the broadcaster
  function run() external override {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    IStarrHook _hook = IStarrHook(vm.envAddress('STARR_HOOK'));
    StarrRiskOracle _oracle = StarrRiskOracle(address(_hook.RISK_READER()));
    IStarrSeatAuction _seat = _hook.SEATS();
    IStarrBasketFactory _factory = IStarrBasketFactory(address(_hook.REGISTRY()));

    vm.startBroadcast();
    (, address _keeper,) = vm.readCallers();
    uint256 _held = IERC20(_p.quote).balanceOf(_keeper);
    console.log('days sampled', _seed(_oracle, _p));
    uint256 _count = _factory.basketCount();
    for (uint256 _i; _i < _count; ++_i) {
      address _basket = _factory.basketAt(_i);
      _seat.drip(_basket);
      (uint8 _notch, bool _frozen) = _oracle.riskOf(_basket);
      console.log('dripped basket / notch / frozen', _basket, _notch, _frozen);
    }
    vm.stopBroadcast();
    console.log('tips earned (USDG units)', IERC20(_p.quote).balanceOf(_keeper) - _held);
  }
}
