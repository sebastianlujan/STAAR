// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from 'forge-std/Test.sol';

import {Deploy} from 'script/Deploy.sol';

import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {RoundHints} from 'test/utils/RoundHints.sol';

/// @notice Forks Robinhood Chain (4663) at the latest block, or at `FORK_BLOCK` when an archive RPC is available,
/// and deploys the real stack with the deploy script, which launches the Tech basket's pool at its NAV
abstract contract IntegrationBase is Test, Deploy {
  StarrRiskOracle internal _oracle;
  StarrBasketVault internal _basket;
  StarrHook internal _hook;
  DeploymentParams internal _config;
  address[] internal _feeds;
  uint80[] internal _hints;
  /// @dev The gas every `sample` spent; per transaction, with cold storage, only under `--isolate`
  uint256 internal _sampleGas;

  function setUp() public virtual override {
    super.setUp();
    uint256 _block = vm.envOr('FORK_BLOCK', uint256(0));
    if (_block == 0) vm.createSelectFork(vm.rpcUrl('robinhood'));
    else vm.createSelectFork(vm.rpcUrl('robinhood'), _block);

    _config = _deploymentParams[_MAINNET];
    // A full-window seed over every listed feed outlasts the public RPC's minutes of state, so it keeps the Tech legs
    if (_seedDays() == 0) {
      delete _config.listedTokens;
      delete _config.listedFeeds;
      delete _config.listedDdExempt;
    }
    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();
    if (_seedDays() != 0) _oracleParams.seedDays = _seedDays();
    // The oracle owner is the caller and the hook is mined for this contract's CREATE2 address
    vm.startPrank(address(this));
    Deployment memory _d = _deploy(_config, _oracleParams, _fees, _seatConfig(_minRent));
    vm.stopPrank();
    (_oracle, _basket, _hook) = (_d.oracle, _d.basket, _d.hook);

    _feeds = _hintFeeds(_oracle, _config.marketFeed);
    _hints = new uint80[](_feeds.length);
  }

  /// @dev Called after the day is chosen and before its sample; the replay moves block time here
  function _beforeSample(uint40 _day) internal virtual {}

  /// @dev Every fork read hits the public RPC, so tests that only need a few samples shorten the seed window
  function _seedDays() internal view virtual returns (uint40) {
    return 0;
  }

  function _create2Deployer() internal view virtual override returns (address) {
    return address(this);
  }

  /// @dev Samples the next ready grid day with hints found on the real feeds, false when none is ready
  function _sampleNextDay() internal returns (bool _sampled, uint40 _day) {
    try _oracle.nextDay() returns (uint40 _next) {
      _day = _next;
    } catch {
      return (false, 0);
    }
    uint256 _time = _oracle.gridTime(_day);
    _beforeSample(_day);
    for (uint256 _i; _i < _feeds.length; ++_i) {
      _hints[_i] = RoundHints.find(IAggregatorV3(_feeds[_i]), _time, _hints[_i]);
    }
    uint256 _gas = gasleft();
    _oracle.sample(_hints);
    _sampleGas += _gas - gasleft();
    return (true, _day);
  }

  /// @dev Samples every ready day and returns how many
  function _seed() internal returns (uint256 _days) {
    bool _sampled = true;
    while (_sampled) {
      (_sampled,) = _sampleNextDay();
      if (_sampled) ++_days;
    }
  }
}
