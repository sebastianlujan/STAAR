// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IUnlockCallback} from '@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol';
import {IERC20Minimal} from '@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {ImmutableState} from '@uniswap/v4-periphery/src/base/ImmutableState.sol';
import {StarrSeatAuction} from 'contracts/StarrSeatAuction.sol';
import {stdError} from 'forge-std/StdError.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrSeatAuctionPoolManager is PoolManagerHarness, IUnlockCallback {
  uint40 internal constant _AUCTION = 15 minutes;
  uint40 internal constant _TERM = 1 days;
  // odd, so half a term rounds down
  uint256 internal constant _RENT = 1_000_001;
  // The rent vested over half the term
  uint256 internal constant _HALF_RENT = 500_000;
  // The keeper tip of a 1-hour window, paid out of the rent each drip moves
  uint256 internal constant _TIP = 1000;
  uint256 internal constant _CLAIM0 = 300_000;
  uint256 internal constant _CLAIM1 = 700_000;
  // No flag bits, so the PoolManager never calls it; a non-zero hook needs the dynamic fee flag (base LP fee 0)
  address internal constant _NO_HOOK = address(uint160(0x5ea7) << 144);

  address internal _basket;
  address internal _keeper = makeAddr('keeper');
  MockRiskReader internal _reader = new MockRiskReader();
  StarrSeatAuction internal _seat;
  PoolKey internal _poolKey;

  function setUp() public {
    deployHarness();
    _poolKey = PoolKey(currency0, currency1, LPFeeLibrary.DYNAMIC_FEE_FLAG, 60, IHooks(_NO_HOOK));
    IStarrSeatAuction.Config memory _c;
    _c.auctionDuration = _AUCTION;
    _c.termDuration = _TERM;
    _c.keeperTip = _TIP;
    for (uint256 _n; _n < 12; ++_n) {
      _c.minRent[_n] = _RENT;
    }
    _seat = new StarrSeatAuction(manager, _reader, _NO_HOOK, currency1, 60, _c);
    // The seat derives a basket's pool key, so the basket is the pool's currency0
    _basket = Currency.unwrap(currency0);
    _reader.setRisk(_basket, 0, false);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
    IERC20Minimal(Currency.unwrap(currency1)).approve(address(_seat), type(uint256).max);
  }

  function test_Drip_WhenIdleForHalfATerm() external {
    _addLiquidity(-60, 60);
    _seatTerm(_RENT);
    vm.warp(block.timestamp + _TERM / 2);

    // Uncapped: every swap and liquidity change accrues first, so the liquidity in range now was in range all along
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Dripped(_basket, _HALF_RENT - _TIP);
    _drip();
    assertEq(_escrow(), _RENT - _HALF_RENT, 'the rest of the rent vests later');
    _assertPaid(_HALF_RENT, _TIP);
  }

  function test_Drip_WhenCalledTwiceInOneBlock() external {
    _addLiquidity(-60, 60);
    _seatTerm(_RENT);
    vm.warp(block.timestamp + _TERM / 2);
    _drip();

    vm.recordLogs();
    _drip();
    assertEq(vm.getRecordedLogs().length, 0, 'no second donate');
    assertEq(_escrow(), _RENT - _HALF_RENT);
    _assertPaid(_HALF_RENT, _TIP);
  }

  function test_Drip_WhenAKeeperDripsEveryWindow() external {
    _addLiquidity(-60, 60);
    _seatTerm(_RENT);
    for (uint256 _i; _i < _TERM / 1 hours; ++_i) {
      vm.warp(block.timestamp + 1 hours);
      _drip();
    }
    assertEq(_escrow(), 0, 'the whole rent is paid out by the term end');
    _assertPaid(_RENT, 24 * _TIP);
  }

  function test_Drip_WhenNoLiquidityIsInRange() external {
    _addLiquidity(60, 120);
    _seatTerm(_RENT);
    vm.warp(block.timestamp + _TERM / 2);

    _drip();
    assertEq(_escrow(), _RENT);
    assertEq(currency1.balanceOf(_keeper), 0, 'tip without a donate');
    (, uint256 _growth1) = StateLibrary.getFeeGrowthGlobals(manager, _poolKey.toId());
    assertEq(_growth1, 0);

    // Nobody was in range, so the vested half moved to the carry: liquidity added now earns none of it at once
    _addLiquidity(-60, 60);
    _drip();
    assertEq(_escrow(), _RENT, 'paid out twice in one block');
    // An hour later: that hour of the rent, 41_667, and the carry's share of the hour, 20_834 rounded up
    vm.warp(block.timestamp + 1 hours);
    _drip();
    assertEq(_escrow(), _RENT - 62_501);
    _assertPaid(62_501, _TIP);
  }

  function test_Drip_WhenTheSeatHoldsClaims() external {
    _addLiquidity(-60, 60);
    manager.unlock(abi.encode(address(_seat)));

    vm.recordLogs();
    _drip();
    assertEq(vm.getRecordedLogs().length, 0, 'claims are not rent');
    assertEq(manager.balanceOf(address(_seat), currency1.toId()), _CLAIM1);
    _assertDonated(0, 0);
  }

  function test_ClaimFees_WhenTheSeatIsAnOperator() external {
    manager.unlock(abi.encode(address(this)));
    manager.setOperator(address(_seat), true);
    uint256 _before = currency1.balanceOf(address(this));

    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.FeesClaimed(address(this), currency1, _CLAIM1);
    _seat.claimFees(currency1, _CLAIM1);
    assertEq(currency1.balanceOf(address(this)) - _before, _CLAIM1);
    assertEq(manager.balanceOf(address(this), currency1.toId()), 0);
    assertEq(manager.balanceOf(address(this), currency0.toId()), _CLAIM0);
  }

  function test_ClaimFees_WhenTheSeatIsNotApproved() external {
    manager.unlock(abi.encode(address(this)));

    vm.expectRevert(stdError.arithmeticError);
    _seat.claimFees(currency1, _CLAIM1);
  }

  function test_ClaimFees_WhenAnotherAccountClaims() external {
    // The seated manager holds claims and made the seat its operator; another operator account has none
    _seatTerm(_RENT);
    manager.unlock(abi.encode(address(this)));
    manager.setOperator(address(_seat), true);
    address _other = makeAddr('other');

    vm.startPrank(_other);
    manager.setOperator(address(_seat), true);
    vm.expectRevert(stdError.arithmeticError);
    _seat.claimFees(currency1, _CLAIM1);
    vm.stopPrank();
    assertEq(manager.balanceOf(address(this), currency1.toId()), _CLAIM1);
  }

  function test_Drip_WhenRentCarriesOver() external {
    _addLiquidity(-60, 60);
    _seatTerm(_RENT);
    vm.warp(block.timestamp + _TERM / 2);
    _drip();
    vm.warp(block.timestamp + _TERM / 2);
    _seatTerm(2 * _RENT);

    // An hour of the new rent, 83_333, and the carry's share of the 47_700 s since the last payout, of 500_001,
    // 276_043 rounded up
    vm.warp(block.timestamp + 1 hours);
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Dripped(_basket, 83_333 + 276_043 - _TIP);
    _drip();
    // A term later the rent has vested and the carry's share is all of it
    vm.warp(block.timestamp + _TERM);
    _drip();
    assertEq(_escrow(), 0, 'the carry and the second rent are paid out');
    _assertPaid(3 * _RENT, 3 * _TIP);
  }

  function test_UnlockCallback_WhenTheCallerIsNotThePoolManager() external {
    vm.expectRevert(ImmutableState.NotPoolManager.selector);
    _seat.unlockCallback(abi.encode(0, 0, 1));
  }

  /// @notice Mints claims to the encoded account, as the hook does with the seated fee, and pays for them
  function unlockCallback(bytes calldata _data) external returns (bytes memory) {
    address _to = abi.decode(_data, (address));
    _mintClaim(_to, currency0, _CLAIM0);
    _mintClaim(_to, currency1, _CLAIM1);
    return '';
  }

  function _mintClaim(address _to, Currency _currency, uint256 _amount) internal {
    manager.mint(_to, _currency.toId(), _amount);
    manager.sync(_currency);
    _currency.transfer(address(manager), _amount);
    manager.settle();
  }

  /// @dev Drips as the keeper, which earns the tips
  function _drip() internal {
    vm.prank(_keeper);
    _seat.drip(_basket);
  }

  /// @dev Rent paid out so far is the keeper's tips plus what was donated
  function _assertPaid(uint256 _rent, uint256 _tips) internal view {
    assertEq(currency1.balanceOf(_keeper), _tips, 'tips');
    _assertDonated(0, _rent - _tips);
  }

  function _seatTerm(uint256 _rent) internal {
    _seat.bid(_basket, _rent);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
  }

  function _addLiquidity(int24 _lower, int24 _upper) internal {
    modifyLiquidityRouter.modifyLiquidity(_poolKey, ModifyLiquidityParams(_lower, _upper, 1e18, 0), '');
  }

  function _escrow() internal view returns (uint256) {
    return currency1.balanceOf(address(_seat));
  }

  /// @dev Total donated so far, as fee growth times in-range liquidity, which rounds down by up to 1 per drip
  function _assertDonated(uint256 _amount0, uint256 _amount1) internal view {
    (uint256 _growth0, uint256 _growth1) = StateLibrary.getFeeGrowthGlobals(manager, _poolKey.toId());
    uint256 _liquidity = StateLibrary.getLiquidity(manager, _poolKey.toId());
    assertApproxEqAbs((_growth0 * _liquidity) >> 128, _amount0, 2);
    assertApproxEqAbs((_growth1 * _liquidity) >> 128, _amount1, 2);
  }
}
