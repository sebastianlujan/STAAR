// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {BaseHook} from '@uniswap/v4-hooks-public/src/base/BaseHook.sol';
import {HookMiner} from '@uniswap/v4-hooks-public/src/utils/HookMiner.sol';
import {Test} from 'forge-std/Test.sol';

contract SmokeHook is BaseHook {
  constructor(IPoolManager _poolManager) BaseHook(_poolManager) {}

  function getHookPermissions() public pure override returns (Hooks.Permissions memory _permissions) {
    _permissions.beforeSwap = true;
  }
}

contract UnitDependencies is Test {
  IPoolManager internal _poolManager = IPoolManager(makeAddr('poolManager'));

  function test_Find_WhenFlagsAreBeforeSwap() external {
    uint160 _flags = uint160(Hooks.BEFORE_SWAP_FLAG);
    (address _expected, bytes32 _salt) =
      HookMiner.find(address(this), _flags, type(SmokeHook).creationCode, abi.encode(_poolManager));

    SmokeHook _hook = new SmokeHook{salt: _salt}(_poolManager);

    assertEq(address(_hook), _expected);
    assertEq(uint160(address(_hook)) & Hooks.ALL_HOOK_MASK, _flags);
  }
}
