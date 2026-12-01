// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';

contract UnitPoolManagerHarness is PoolManagerHarness {
  function setUp() public {
    deployHarness();
  }

  function test_Initialize_WhenPoolHasNoHook() external {
    PoolKey memory _key = PoolKey(currency0, currency1, 3000, 60, IHooks(address(0)));

    int24 _tick = manager.initialize(_key, TickMath.getSqrtPriceAtTick(0));

    assertEq(_tick, 0);
  }
}
