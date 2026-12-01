// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {PoolModifyLiquidityTest} from '@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {TestERC20} from '@uniswap/v4-core/src/test/TestERC20.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {Test} from 'forge-std/Test.sol';

/// @notice Local v4 PoolManager plus test routers; inherit and call `deployHarness()` in setUp.
/// @dev Requires `pnpm build:v4` first: PoolManager is pinned to solc 0.8.26, so it is loaded from its artifact.
abstract contract PoolManagerHarness is Test {
  IPoolManager public manager;
  PoolSwapTest public swapRouter;
  PoolModifyLiquidityTest public modifyLiquidityRouter;
  Currency public currency0;
  Currency public currency1;

  function deployHarness() public {
    manager = IPoolManager(deployCode('out-v4/PoolManager.sol/PoolManager.json', abi.encode(address(this))));
    swapRouter = new PoolSwapTest(manager);
    modifyLiquidityRouter = new PoolModifyLiquidityTest(manager);

    TestERC20 _tokenA = new TestERC20(type(uint128).max);
    TestERC20 _tokenB = new TestERC20(type(uint128).max);
    // v4 requires currency0 < currency1
    (TestERC20 _low, TestERC20 _high) = address(_tokenA) < address(_tokenB) ? (_tokenA, _tokenB) : (_tokenB, _tokenA);
    currency0 = Currency.wrap(address(_low));
    currency1 = Currency.wrap(address(_high));

    _low.approve(address(swapRouter), type(uint256).max);
    _high.approve(address(swapRouter), type(uint256).max);
    _low.approve(address(modifyLiquidityRouter), type(uint256).max);
    _high.approve(address(modifyLiquidityRouter), type(uint256).max);
  }
}
