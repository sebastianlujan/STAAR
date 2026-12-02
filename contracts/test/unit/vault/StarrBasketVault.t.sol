// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {TestERC20} from '@uniswap/v4-core/src/test/TestERC20.sol';
import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {Test} from 'forge-std/Test.sol';
import {IStarrBasketVault} from 'interfaces/IStarrBasketVault.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {LibString} from 'solady/utils/LibString.sol';
import {ReentrancyGuardTransient} from 'solady/utils/ReentrancyGuardTransient.sol';
import {SafeTransferLib} from 'solady/utils/SafeTransferLib.sol';

contract UnitStarrBasketVault is Test {
  uint256 internal constant _UNITS_A = 3;
  uint256 internal constant _UNITS_B = 1e18 + 7;
  uint256 internal constant _FUNDS = type(uint128).max;

  address internal _bob = makeAddr('bob');
  TestERC20 internal _legA = new TestERC20(_FUNDS);
  TestERC20 internal _legB = new TestERC20(_FUNDS);
  StarrBasketVault internal _vault;

  function setUp() public {
    _vault = new StarrBasketVault('Basket', 'BSKT', _tokens(address(_legA), address(_legB)), _units(_UNITS_A, _UNITS_B));
    _legA.approve(address(_vault), type(uint256).max);
    _legB.approve(address(_vault), type(uint256).max);
  }

  function test_WhenTheLegsAreInvalid() external {
    _expectInvalid(new address[](0), new uint256[](0));
    _expectInvalid(_tokens(address(_legA), address(_legB)), new uint256[](1));
    _expectInvalid(_tokens(address(_legA), address(0)), _units(1, 1));
    _expectInvalid(_tokens(address(_legA), address(_legB)), _units(1, 0));
    _expectInvalid(_tokens(address(_legA), address(_legA)), _units(1, 1));
  }

  function test_WhenTheVaultIsDeployed() external {
    assertEq(_vault.name(), 'Basket');
    assertEq(_vault.symbol(), 'BSKT');
    assertEq(_vault.decimals(), 18);
    (address[] memory _t, uint256[] memory _u) = _vault.legs();
    assertEq(_t, _tokens(address(_legA), address(_legB)));
    assertEq(_u, _units(_UNITS_A, _UNITS_B));
    string memory _max = '0123456789abcdef0123456789abcdef';
    assertEq(new StarrBasketVault(_max, _max, _t, _u).symbol(), _max);
    vm.expectRevert(LibString.TooBigForSmallString.selector);
    new StarrBasketVault(string.concat(_max, '!'), 'BSKT', _t, _u);
  }

  function test_WhenMintingOrRedeemingZeroShares() external {
    vm.expectRevert(IStarrBasketVault.StarrBasketVault_ZeroShares.selector);
    _vault.mint(0, _bob);
    vm.expectRevert(IStarrBasketVault.StarrBasketVault_ZeroShares.selector);
    _vault.redeem(0, _bob);
  }

  function test_WhenMintingShares() external {
    vm.expectEmit(address(_vault));
    emit IStarrBasketVault.Minted(address(this), _bob, 1, _units(1, 2));
    assertEq(_vault.mint(1, _bob), _units(1, 2));
    assertEq(_vault.balanceOf(_bob), 1);
    assertEq(_legB.balanceOf(address(this)), _FUNDS - 2);
    assertEq(_vault.mint(1.5e18, _bob), _units(5, 1.5e18 + 11));
    vm.mockCallRevert(address(_legB), abi.encodeWithSelector(TestERC20.transferFrom.selector), 'paused');
    vm.expectRevert(SafeTransferLib.TransferFromFailed.selector);
    _vault.mint(1e18, _bob);
  }

  function test_WhenRedeemingShares() external {
    _vault.mint(2e18, address(this));
    vm.expectEmit(address(_vault));
    emit IStarrBasketVault.Redeemed(address(this), _bob, 1.5e18, _units(4, 1.5e18 + 10));
    _vault.redeem(1.5e18, _bob);
    assertEq(_vault.balanceOf(address(this)), 0.5e18);
    assertEq(_legA.balanceOf(_bob), 4);
    assertEq(_legB.balanceOf(_bob), 1.5e18 + 10);
    assertEq(_vault.redeem(1, _bob), _units(0, 1));
  }

  function test_WhenALegTransferRevertsOrReturnsFalseOnRedeem() external {
    vm.mockCallRevert(address(_legB), abi.encodeWithSelector(TestERC20.transfer.selector), 'paused');
    _redeemOwingLegB(_bob);
    vm.clearMockedCalls();
    vm.mockCall(address(_legB), abi.encodeWithSelector(TestERC20.transfer.selector), abi.encode(false));
    _redeemOwingLegB(address(this));
  }

  function test_WhenClaiming() external {
    assertEq(_vault.claim(address(_legA), address(this)), 0);
    vm.mockCall(address(_legB), abi.encodeWithSelector(TestERC20.transfer.selector), abi.encode(false));
    _redeemOwingLegB(_bob);
    vm.clearMockedCalls();
    assertEq(_vault.claim(address(_legB), address(this)), 0, 'claimed for another account');
    address _to = makeAddr('to');
    vm.expectEmit(address(_vault));
    emit IStarrBasketVault.Claimed(address(_legB), _bob, _to, _UNITS_B);
    vm.startPrank(_bob);
    assertEq(_vault.claim(address(_legB), _to), _UNITS_B);
    assertEq(_vault.claim(address(_legB), _bob), 0);
    assertEq(_legB.balanceOf(_to), _UNITS_B);
    assertEq(_legB.balanceOf(_bob), 0);
  }

  function test_WhenALegTokenReenters() external {
    ReentrantLeg _leg = new ReentrantLeg();
    _vault = new StarrBasketVault('R', 'R', _tokens(address(new ReentrantLeg()), address(_leg)), _units(1, 1));
    _vault.mint(3e18, address(this));
    assertEq(_leg.reentry(), abi.encodeWithSelector(ReentrancyGuardTransient.Reentrancy.selector));
    _vault.redeem(1e18, address(this));
    assertEq(_leg.reentry(), abi.encodeWithSelector(ReentrancyGuardTransient.Reentrancy.selector));
    assertEq(_leg.seenSupply(), 2e18);
  }

  function test_WhenMintingThenRedeemingAnyAmount(uint256 _shares, uint256 _part) external {
    _shares = bound(_shares, 1, 1e30);
    _part = bound(_part, 1, _shares);
    uint256[] memory _in = _vault.mint(_shares, address(this));
    uint256[] memory _out = _vault.redeem(_part, address(this));
    // Sums what is due, sent or owed, so an overdraw that turns into a debt still fails
    uint256[] memory _rest = _part < _shares ? _vault.redeem(_shares - _part, address(this)) : new uint256[](2);
    assertLe(_out[0] + _rest[0], _in[0]);
    assertLe(_out[1] + _rest[1], _in[1]);
  }

  function test_WhenMintingAndRedeemingInAnyOrder(uint256[12] calldata _steps) external {
    for (uint256 _i; _i < _steps.length; ++_i) {
      uint256 _step = _steps[_i];
      uint256 _balance = _vault.balanceOf(address(this));
      if (_step & 1 != 0) {
        vm.prank(_bob);
        _vault.claim(address(_legB), _bob);
      } else if (_step & 2 == 0 || _balance == 0) {
        _vault.mint(bound(_step >> 8, 1, 1e30), address(this));
      } else {
        if (_step & 4 != 0) vm.mockCallRevert(address(_legB), abi.encodeWithSelector(TestERC20.transfer.selector), '');
        _vault.redeem(bound(_step >> 8, 1, _balance), _step & 8 == 0 ? address(this) : _bob);
        vm.clearMockedCalls();
      }
      _assertBacked(_legA, _UNITS_A);
      _assertBacked(_legB, _UNITS_B);
    }
  }

  function _redeemOwingLegB(address _receiver) internal {
    _vault.mint(1e18, address(this));
    vm.expectEmit(address(_vault));
    emit IStarrBasketVault.LegOwed(address(_legB), _receiver, _UNITS_B);
    _vault.redeem(1e18, _receiver);
    assertEq(_vault.owed(address(_legB), _receiver), _UNITS_B);
    assertEq(_legA.balanceOf(address(_vault)), 0);
  }

  function _assertBacked(TestERC20 _leg, uint256 _legUnits) internal view {
    uint256 _owed = _vault.owed(address(_leg), address(this)) + _vault.owed(address(_leg), _bob);
    assertGe(_leg.balanceOf(address(_vault)), FixedPointMathLib.mulDiv(_vault.totalSupply(), _legUnits, 1e18) + _owed);
  }

  function _expectInvalid(address[] memory _t, uint256[] memory _u) internal {
    vm.expectRevert(IStarrBasketVault.StarrBasketVault_InvalidLegs.selector);
    new StarrBasketVault('Basket', 'BSKT', _t, _u);
  }

  function _tokens(address _a, address _b) internal pure returns (address[] memory _t) {
    _t = new address[](2);
    (_t[0], _t[1]) = (_a, _b);
  }

  function _units(uint256 _a, uint256 _b) internal pure returns (uint256[] memory _u) {
    _u = new uint256[](2);
    (_u[0], _u[1]) = (_a, _b);
  }
}

/// @notice Leg token whose every call, `transfer` and `transferFrom` alike, tries to reenter the vault and returns true
contract ReentrantLeg {
  uint256 public seenSupply;
  bytes public reentry;

  fallback(bytes calldata) external returns (bytes memory) {
    seenSupply = StarrBasketVault(msg.sender).totalSupply();
    delete reentry;
    try StarrBasketVault(msg.sender).claim(address(this), address(this)) {}
    catch (bytes memory _reason) {
      reentry = _reason;
    }
    return abi.encode(true);
  }
}
