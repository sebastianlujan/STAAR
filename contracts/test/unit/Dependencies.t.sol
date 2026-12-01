// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {BaseHook} from '@openzeppelin/uniswap-hooks/base/BaseHook.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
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

  function test_BaseHook_WhenTheAddressFlagsMismatch() external {
    // afterSwap set where beforeSwap is expected: the OZ base validates the address in its constructor
    address _wrong = address(uint160(0x4444 << 144) | Hooks.AFTER_SWAP_FLAG);
    vm.expectRevert(abi.encodeWithSelector(Hooks.HookAddressNotValid.selector, _wrong));
    deployCodeTo('Dependencies.t.sol:SmokeHook', abi.encode(_poolManager), _wrong);
  }
}
