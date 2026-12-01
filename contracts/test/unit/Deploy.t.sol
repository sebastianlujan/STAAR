// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from 'forge-std/Test.sol';

import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {Deploy} from 'script/Deploy.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';

contract UnitDeploy is Test, Deploy {
  function test_LoadParams_WhenTheFileIsMissing() external view {
    (IStarrRiskOracle.Params memory _o, uint24[12] memory _fees) = _loadParams('test/fixtures/missing.json');
    assertEq(_o.lambda, 0.97e18);
    assertEq(_o.hysteresis, 432_000);
    assertEq(_o.seedDays, 150);
    assertEq(_o.ddSafe, 4e18);
    assertEq(_o.ddDistress, 1.5e18);
    for (uint24 _n; _n < 12; ++_n) {
      assertEq(_fees[_n], 500 + 500 * _n);
    }
  }

  function test_LoadParams_WhenTheFileExists() external view {
    (IStarrRiskOracle.Params memory _o, uint24[12] memory _fees) = _loadParams('test/fixtures/params.json');
    assertEq(_o.lambda, 0.94e18);
    assertEq(_o.hysteresis, 86_400);
    assertEq(_o.seedDays, 90);
    assertEq(_o.ddSafe, 3e18);
    assertEq(_o.ddDistress, 1e18);
    for (uint24 _n; _n < 12; ++_n) {
      assertEq(_fees[_n], 100 + 100 * _n);
    }
  }

  function test_LoadParams_WhenTheFeeCountIsWrong() external {
    string memory _path = string.concat(vm.projectRoot(), '/test/fixtures/bad-count.json');
    vm.expectRevert(Deploy_InvalidFeeCount.selector);
    this.loadParamsExternal(_path);
  }

  function test_Hook_WhenFeesAreNotMonotone() external {
    uint24[12] memory _fees;
    for (uint24 _n; _n < 12; ++_n) {
      _fees[_n] = 500 + 500 * _n;
    }
    _fees[5] = 1;
    address _where = address(uint160(0x4444 << 144) | Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG);
    bytes memory _args =
      abi.encode(makeAddr('pm'), makeAddr('oracle'), makeAddr('basket'), address(1), address(2), 60, _fees);
    vm.expectRevert(IStarrHook.StarrHook_InvalidFees.selector);
    deployCodeTo('StarrHook.sol:StarrHook', _args, _where);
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
}
