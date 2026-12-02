// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {FaucetToken} from 'contracts/testnet/FaucetToken.sol';
import {Test} from 'forge-std/Test.sol';
import {IFaucetToken} from 'interfaces/IFaucetToken.sol';

contract UnitFaucetToken is Test {
  uint256 internal constant _CAP = 10_000e6;

  FaucetToken internal _token = new FaucetToken('USDG (STARR testnet)', 'USDG', 6, _CAP);

  function test_WhenTheAmountIsAboveTheCap() external {
    vm.expectRevert(abi.encodeWithSelector(IFaucetToken.FaucetToken_AboveCap.selector, _CAP + 1, _CAP));
    _token.mint(address(this), _CAP + 1);
  }

  function test_WhenTheAmountIsWithinTheCap(address _to) external {
    vm.assume(_to != address(0));
    // it should mint the amount to the recipient
    vm.prank(makeAddr('anyone'));
    _token.mint(_to, _CAP);
    assertEq(_token.balanceOf(_to), _CAP);
    assertEq(_token.totalSupply(), _CAP);

    // it should keep the decimals and read as never paused
    assertEq(_token.decimals(), 6);
    assertEq(_token.symbol(), 'USDG');
    assertFalse(_token.paused());
    assertFalse(_token.oraclePaused());
  }
}
