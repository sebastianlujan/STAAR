// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IStarrAccess} from 'interfaces/IStarrAccess.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {NavLib} from 'libraries/NavLib.sol';
import {Deploy} from 'script/Deploy.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {MockERC20} from 'solmate/src/test/utils/mocks/MockERC20.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';

contract UnitDeploy is PoolManagerHarness, Deploy {
  /// @notice The real USDG address, so the basket salt must be mined to sort below it
  address internal constant _USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;

  function test_SetUp_MapsTheForkLikeMainnet() external view {
    DeploymentParams memory _mainnet = _deploymentParams[_MAINNET];
    DeploymentParams memory _fork = _deploymentParams[_FORK];
    assertNotEq(_mainnet.poolManager, address(0));
    assertEq(keccak256(abi.encode(_fork)), keccak256(abi.encode(_mainnet)));
  }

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
    IStarrSeatAuction _seat = StarrHook(_hookAddress()).SEATS();
    assertEq(_seat.HOOK(), _hookAddress());
    assertEq(_seat.AUCTION_DURATION(), 15 minutes);
    assertEq(_seat.TERM_DURATION(), 1 days);
    assertEq(_seat.minRent(11), 120e6);
    assertEq(_seat.KEEPER_TIP(), 0.05e6);
  }

  function test_Deploy_WiresTheFactoryAsTheHookRegistry() external {
    Deployment memory _d = _deployLocal();
    assertEq(address(_d.factory.ORACLE()), address(_d.oracle));
    assertEq(_d.factory.QUOTE(), _USDG);
    assertEq(address(_d.hook.REGISTRY()), address(_d.factory));
    assertEq(address(_d.hook.RISK_READER()), address(_d.oracle));
    assertEq(Currency.unwrap(_d.hook.QUOTE()), _USDG);
    assertEq(_d.hook.TICK_SPACING(), 60);
    assertEq(_d.hook.feeByNotch(11), 6000);
    assertEq(_d.hook.SEATS().HOOK(), address(_d.hook));
  }

  function test_Deploy_CreatesTheBasketBelowTheQuote() external {
    Deployment memory _d = _deployLocal();
    assertTrue(_d.factory.isBasket(address(_d.basket)));
    assertEq(_d.factory.basketCount(), 1);
    assertLt(uint160(address(_d.basket)), uint160(_USDG));
    assertEq(_d.basket.name(), 'STARR Tech Basket');
    assertEq(_d.basket.symbol(), 'TECH');
  }

  function test_Deploy_InitializesThePoolAtNav() external {
    Deployment memory _d = _deployLocal();
    (uint160 _sqrtPrice,,,) = StateLibrary.getSlot0(manager, _d.hook.poolKeyOf(address(_d.basket)).toId());
    // NAV is 100 + 200 USD, and one share is 1e18 raw units against 1e6 raw units of USDG
    uint256 _price = FixedPointMathLib.fullMulDiv(uint256(_sqrtPrice) * _sqrtPrice, 1e30, 1 << 192);
    assertApproxEqRel(_price, 300e18, 1e-9 ether);
  }

  function test_Deploy_LeavesNoWorkingAdmin() external {
    Deployment memory _d = _deployLocal();
    assertTrue(_d.oracle.locked());
    address _newFeed = address(new MockAggregator(8));
    vm.expectRevert(IStarrAccess.StarrRiskOracle_Locked.selector);
    _d.oracle.setAsset(makeAddr('newLeg'), _newFeed, false);
  }

  function test_SqrtPrice_MatchesTheFeedPrice() external pure {
    // 735.12 USD, 8 feed decimals, SPY 18 decimals against USDG 6 decimals
    uint160 _sqrtPrice = NavLib.sqrtPriceX96(73_512_000_000, 8, 18, 6);
    // price1/price0 in raw units is sqrtP^2 / 2^192, and one SPY is 1e12 raw units of USDG per 1e18
    uint256 _price = FixedPointMathLib.fullMulDiv(uint256(_sqrtPrice) * _sqrtPrice, 1e30, 1 << 192);
    assertApproxEqRel(_price, 735.12e18, 1e-9 ether);
  }

  function loadParamsExternal(string memory _path) external view {
    _loadParams(_path);
  }

  function _hookArgs(uint24[12] memory _fees, uint256[12] memory _minRent) internal returns (bytes memory) {
    return
      abi.encode(makeAddr('pm'), makeAddr('oracle'), makeAddr('registry'), address(2), 60, _fees, _seatConfig(_minRent));
  }

  /// @dev The real deploy on a local PoolManager: two legs worth 100 and 200 USD and a 6-decimal quote at USDG's address
  function _deployLocal() internal returns (Deployment memory _d) {
    deployHarness();
    // Only the decimals matter, and they are immutable, so the runtime code alone carries them
    vm.etch(_USDG, address(new MockERC20('Global Dollar', 'USDG', 6)).code);
    MockAggregator _market = new MockAggregator(8);
    _market.setRound(1, 735e8, block.timestamp);
    DeploymentParams memory _p;
    _p.marketFeed = address(_market);
    _p.tokens = new address[](2);
    _p.feeds = new address[](2);
    _p.ddExempt = new bool[](2);
    _p.basketUnits = new uint256[](2);
    for (uint256 _i; _i < 2; ++_i) {
      MockAggregator _feed = new MockAggregator(8);
      _feed.setRound(1, int256(100e8 * (_i + 1)), block.timestamp);
      _p.tokens[_i] = makeAddr(string.concat('leg', vm.toString(_i)));
      _p.feeds[_i] = address(_feed);
      _p.basketUnits[_i] = 1e18;
    }
    _p.poolManager = address(manager);
    _p.quote = _USDG;
    _p.tickSpacing = 60;
    (IStarrRiskOracle.Params memory _o, uint24[12] memory _fees, uint256[12] memory _minRent) =
      _loadParams('test/fixtures/missing.json');

    // The oracle owner is the caller and the hook is mined for this contract's CREATE2 address
    vm.prank(address(this));
    _d = _deploy(_p, _o, _fees, _seatConfig(_minRent));
  }

  function _create2Deployer() internal view override returns (address) {
    return address(this);
  }

  function _hookAddress() internal pure returns (address) {
    return address(uint160(0x4444 << 144) | _HOOK_FLAGS);
  }
}
