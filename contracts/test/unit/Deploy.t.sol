// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';
import {IStarrAccess} from 'interfaces/IStarrAccess.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {Deploy} from 'script/Deploy.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';

contract UnitDeploy is PoolManagerHarness, Deploy {
  function test_LoadParams_WhenTheFileIsMissing() external view {
    (IStarrRiskOracle.Params memory _o, uint24[12] memory _fees, uint256[12] memory _minRent) =
      _loadParams('test/fixtures/missing.json');
    assertEq(_o.lambda, 0.97e18);
    assertEq(_o.hysteresis, 432_000);
    assertEq(_o.seedDays, 150);
    assertEq(_o.ddSafe, 4e18);
    assertEq(_o.ddDistress, 1.5e18);
    for (uint24 _n; _n < 12; ++_n) {
      assertEq(_fees[_n], 500 + 500 * _n);
      assertEq(_minRent[_n], 10e6 * (uint256(_n) + 1));
    }
  }

  function test_LoadParams_WhenTheFileExists() external view {
    (IStarrRiskOracle.Params memory _o, uint24[12] memory _fees, uint256[12] memory _minRent) =
      _loadParams('test/fixtures/params.json');
    assertEq(_o.lambda, 0.94e18);
    assertEq(_o.hysteresis, 86_400);
    assertEq(_o.seedDays, 90);
    assertEq(_o.ddSafe, 3e18);
    assertEq(_o.ddDistress, 1e18);
    for (uint24 _n; _n < 12; ++_n) {
      assertEq(_fees[_n], 100 + 100 * _n);
      assertEq(_minRent[_n], 1e6 * (uint256(_n) + 1));
    }
  }

  function test_LoadParams_WhenTheFeeCountIsWrong() external {
    string memory _path = string.concat(vm.projectRoot(), '/test/fixtures/bad-count.json');
    vm.expectRevert(Deploy_InvalidFeeCount.selector);
    this.loadParamsExternal(_path);
  }

  function test_LoadParams_WhenTheMinRentCountIsWrong() external {
    string memory _path = string.concat(vm.projectRoot(), '/test/fixtures/bad-min-rent-count.json');
    vm.expectRevert(Deploy_InvalidMinRentCount.selector);
    this.loadParamsExternal(_path);
  }

  function test_Hook_WhenFeesAreNotMonotone() external {
    (, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams('test/fixtures/missing.json');
    _fees[5] = 1;
    vm.expectRevert(IStarrHook.StarrHook_InvalidFees.selector);
    deployCodeTo('StarrHook.sol:StarrHook', _hookArgs(_fees, _minRent), _hookAddress());
  }

  function test_Hook_WhenMinedWithTheDeployFlags() external {
    (, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams('test/fixtures/missing.json');
    assertEq(
      _HOOK_FLAGS,
      Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
        | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG
    );
    // BaseHook's constructor reverts unless the address flags match the permissions exactly
    deployCodeTo('StarrHook.sol:StarrHook', _hookArgs(_fees, _minRent), _hookAddress());
    IStarrSeatAuction _seat = StarrHook(_hookAddress()).SEAT();
    assertEq(_seat.HOOK(), _hookAddress());
    assertEq(_seat.AUCTION_DURATION(), 15 minutes);
    assertEq(_seat.TERM_DURATION(), 1 days);
    assertEq(_seat.minRent(11), 120e6);
  }

  function test_Deploy_LeavesNoWorkingAdmin() external {
    deployHarness();
    MockAggregator _market = new MockAggregator(8);
    _market.setRound(1, 735e8, block.timestamp);
    DeploymentParams memory _p;
    _p.marketFeed = address(_market);
    _p.tokens = new address[](1);
    _p.tokens[0] = makeAddr('leg');
    _p.feeds = new address[](1);
    _p.feeds[0] = address(new MockAggregator(8));
    _p.ddExempt = new bool[](1);
    _p.basketUnits = new uint256[](1);
    _p.basketUnits[0] = 1e18;
    _p.poolManager = address(manager);
    _p.currency0 = Currency.unwrap(currency0);
    _p.currency1 = Currency.unwrap(currency1);
    _p.tickSpacing = 60;
    (IStarrRiskOracle.Params memory _o, uint24[12] memory _fees, uint256[12] memory _minRent) =
      _loadParams('test/fixtures/missing.json');
    address _newFeed = address(new MockAggregator(8));
    // The harness tokens have no `decimals`, which the initial price reads
    vm.mockCall(_p.currency0, abi.encodeWithSelector(IERC20.decimals.selector), abi.encode(uint8(18)));
    vm.mockCall(_p.currency1, abi.encodeWithSelector(IERC20.decimals.selector), abi.encode(uint8(6)));

    // The oracle owner is the caller and the hook is mined for this contract's CREATE2 address
    vm.startPrank(address(this));
    (StarrRiskOracle _oracle,,) = _deploy(_p, _o, _fees, _seatConfig(_minRent));
    assertTrue(_oracle.locked());
    vm.expectRevert(IStarrAccess.StarrRiskOracle_Locked.selector);
    _oracle.setAsset(makeAddr('newLeg'), _newFeed, false);
    vm.stopPrank();
  }

  function test_SqrtPrice_MatchesTheFeedPrice() external pure {
    // 735.12 USD, 8 feed decimals, SPY 18 decimals against USDG 6 decimals
    uint160 _sqrtPrice = _sqrtPriceX96(73_512_000_000, 8, 18, 6);
    // price1/price0 in raw units is sqrtP^2 / 2^192, and one SPY is 1e12 raw units of USDG per 1e18
    uint256 _price = FixedPointMathLib.fullMulDiv(uint256(_sqrtPrice) * _sqrtPrice, 1e30, 1 << 192);
    assertApproxEqRel(_price, 735.12e18, 1e-9 ether);
  }

  function loadParamsExternal(string memory _path) external view {
    _loadParams(_path);
  }

  function _hookArgs(uint24[12] memory _fees, uint256[12] memory _minRent) internal returns (bytes memory) {
    return abi.encode(
      makeAddr('pm'), makeAddr('oracle'), makeAddr('basket'), address(1), address(2), 60, _fees, _seatConfig(_minRent)
    );
  }

  function _create2Deployer() internal view override returns (address) {
    return address(this);
  }

  function _hookAddress() internal pure returns (address) {
    return address(uint160(0x4444 << 144) | _HOOK_FLAGS);
  }
}
