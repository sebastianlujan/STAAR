// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test, console} from 'forge-std/Test.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {IFaucetToken} from 'interfaces/IFaucetToken.sol';
import {IMirrorAggregator} from 'interfaces/IMirrorAggregator.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IPositionManager} from 'interfaces/external/IPositionManager.sol';
import {Testnet} from 'script/Testnet.s.sol';

/// @notice Forks Robinhood Chain testnet (46630) and runs both testnet phases end to end: the stand-ins, a synthetic
/// 151-day history written into the mirrors in place of the keeper's `mirror`, then the deploy, seeding and a grade,
/// and the liquidity seed through the real PositionManager.
/// Reads mainnet metadata through `ROBINHOOD_RPC`, like the other integration tests
contract IntegrationTestnet is Test, Testnet {
  /// @notice One round every 12 hours for 151 days, the last one now
  uint256 internal constant _ROUNDS = 302;

  function setUp() public virtual override {
    super.setUp();
    vm.createSelectFork(vm.rpcUrl('robinhood_testnet'));
  }

  function test_Testnet_DeploysOnStandInsAndGrades() external {
    (DeploymentParams memory _p, Deployment memory _d) = _deployGraded();

    // Anyone mints the legs from the faucets and the basket from the legs
    for (uint256 _i; _i < _p.tokens.length; ++_i) {
      IFaucetToken(_p.tokens[_i]).mint(address(this), 1e18);
      IERC20(_p.tokens[_i]).approve(address(_d.basket), 1e18);
    }
    _d.basket.mint(1e18, address(this));
    assertEq(_d.basket.balanceOf(address(this)), 1e18);
  }

  function test_Testnet_SeedsLiquidityAroundNav() external {
    (DeploymentParams memory _p, Deployment memory _d) = _deployGraded();
    PoolKey memory _key = _d.hook.poolKeyOf(address(_d.basket));
    (int24 _lower, int24 _upper) = _range(_p, _d.oracle, address(_d.basket));

    (uint256 _tokenId, uint128 _liquidity) = _seedLiquidity(_p, _d.hook, address(_d.basket), address(this));
    assertGt(_liquidity, 0, 'no liquidity');
    assertEq(IPositionManager(_p.positionManager).ownerOf(_tokenId), address(this), 'position owner');
    assertEq(IPositionManager(_p.positionManager).getPositionLiquidity(_tokenId), _liquidity, 'position liquidity');
    // The pool opened at NAV, inside the range, so the position is the pool's whole in-range liquidity
    (, int24 _tick,,) = StateLibrary.getSlot0(IPoolManager(_p.poolManager), _key.toId());
    assertTrue(_lower <= _tick && _tick < _upper, 'pool price outside the range');
    assertEq(StateLibrary.getLiquidity(IPoolManager(_p.poolManager), _key.toId()), _liquidity, 'pool liquidity');
    assertEq(_d.basket.balanceOf(address(this)) + _d.basket.balanceOf(_p.poolManager), _SEED_SHARES, 'shares');
  }

  /// @dev Both phases on the fork with synthetic history, then seeds the oracle and grades the basket
  function _deployGraded() internal returns (DeploymentParams memory _p, Deployment memory _d) {
    string[] memory _sources;
    (_p, _sources) = _standIns(address(this));
    assertEq(_sources[0], 'robinhood:SPY');
    assertEq(IMirrorAggregator(_p.marketFeed).description(), 'RHSPY / USD');
    assertEq(IERC20(_p.quote).decimals(), 6);
    _writeHistory(_p);

    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();
    // The oracle owner is the caller and the hook is mined for this contract's CREATE2 address
    vm.startPrank(address(this));
    _d = _deploy(_p, _oracleParams, _fees, _seatConfig(_minRent));
    vm.stopPrank();
    (uint160 _sqrtPrice,,,) =
      StateLibrary.getSlot0(IPoolManager(_p.poolManager), _d.hook.poolKeyOf(address(_d.basket)).toId());
    assertGt(_sqrtPrice, 0, 'pool not initialized');

    uint256 _days = _seed(_d.oracle, _p);
    assertGe(_days, 100, 'sampled days');
    _d.oracle.poke(address(_d.basket));
    (uint8 _notch, bool _frozen) = _d.oracle.riskOf(address(_d.basket));
    console.log('days sampled / notch', _days, _notch);
    assertFalse(_frozen, 'basket frozen');
  }

  function _create2Deployer() internal view virtual override returns (address) {
    return address(this);
  }

  /// @dev A correlated random walk: each leg moves with the market times (1 + i/10), plus its own noise
  function _writeHistory(DeploymentParams memory _p) internal {
    address[] memory _feeds = new address[](_p.feeds.length + 1);
    _feeds[0] = _p.marketFeed;
    for (uint256 _i; _i < _p.feeds.length; ++_i) {
      _feeds[_i + 1] = _p.feeds[_i];
    }
    uint80[] memory _ids = new uint80[](_ROUNDS);
    uint256[] memory _times = new uint256[](_ROUNDS);
    int256[][] memory _answers = new int256[][](_feeds.length);
    for (uint256 _f; _f < _feeds.length; ++_f) {
      _answers[_f] = new int256[](_ROUNDS);
    }
    for (uint256 _k; _k < _ROUNDS; ++_k) {
      _ids[_k] = uint80((1 << 64) | (_k + 1));
      _times[_k] = block.timestamp - (_ROUNDS - 1 - _k) * 12 hours;
      int256 _market = int256(uint256(keccak256(abi.encode(_k))) % 301) - 150;
      for (uint256 _f; _f < _feeds.length; ++_f) {
        int256 _last = _k == 0 ? int256(100e8 * (_f + 1)) : _answers[_f][_k - 1];
        int256 _own = _f == 0 ? int256(0) : int256(uint256(keccak256(abi.encode(_k, _f))) % 201) - 100;
        int256 _move = _market * int256(10 + _f) / 10 + _own;
        _answers[_f][_k] = _last * (10_000 + _move) / 10_000;
      }
    }
    for (uint256 _f; _f < _feeds.length; ++_f) {
      IMirrorAggregator(_feeds[_f]).setRounds(_ids, _answers[_f], _times);
    }
  }
}
