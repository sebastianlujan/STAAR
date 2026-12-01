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
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrSeatAuctionPoolManager is PoolManagerHarness, IUnlockCallback {
  uint40 internal constant _AUCTION = 15 minutes;
  uint40 internal constant _TERM = 1 days;
  // odd, so half a term rounds down
  uint256 internal constant _RENT = 1_000_001;
  uint256 internal constant _CLAIM0 = 300_000;
  uint256 internal constant _CLAIM1 = 700_000;
  // No flag bits, so the PoolManager never calls it; a non-zero hook needs the dynamic fee flag (base LP fee 0)
  address internal constant _NO_HOOK = address(uint160(0x5ea7) << 144);

  address internal _basket = makeAddr('basket');
  MockRiskReader internal _reader = new MockRiskReader();
  StarrSeatAuction internal _seat;
  PoolKey internal _poolKey;

  function setUp() public {
    deployHarness();
    _poolKey = PoolKey(currency0, currency1, LPFeeLibrary.DYNAMIC_FEE_FLAG, 60, IHooks(_NO_HOOK));
    IStarrSeatAuction.Config memory _c;
    _c.auctionDuration = _AUCTION;
    _c.termDuration = _TERM;
    for (uint256 _n; _n < 12; ++_n) {
      _c.minRent[_n] = 100;
    }
    _seat = new StarrSeatAuction(manager, _reader, _basket, _poolKey, _c);
    _reader.setRisk(_basket, 0, false);
    manager.initialize(_poolKey, TickMath.getSqrtPriceAtTick(0));
    IERC20Minimal(Currency.unwrap(currency1)).approve(address(_seat), type(uint256).max);
  }

  function test_Drip_WhenTheTermVests() external {
    _addLiquidity(-60, 60);
    _seatTerm(_RENT);

    vm.warp(block.timestamp + _TERM / 2);
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Dripped(0, _RENT / 2);
    _seat.drip();
    assertEq(_escrow(), _RENT - _RENT / 2);
    _assertDonated(0, _RENT / 2);

    vm.warp(block.timestamp + _TERM / 2);
    _seat.drip();
    assertEq(_escrow(), 0, 'the whole rent is donated');
    _assertDonated(0, _RENT);
  }

  function test_Drip_WhenNoLiquidityIsInRange() external {
    _addLiquidity(60, 120);
    _seatTerm(_RENT);
    vm.warp(block.timestamp + _TERM / 2);

    _seat.drip();
    assertEq(_escrow(), _RENT);
    (, uint256 _growth1) = StateLibrary.getFeeGrowthGlobals(manager, _poolKey.toId());
    assertEq(_growth1, 0);

    _addLiquidity(-60, 60);
    _seat.drip();
    assertEq(_escrow(), _RENT - _RENT / 2);
    _assertDonated(0, _RENT / 2);
  }

  function test_Drip_WhenClaimsAreEscrowed() external {
    _addLiquidity(-60, 60);
    _seat.drip();
    _assertDonated(0, 0);

    manager.unlock('');
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Dripped(_CLAIM0, _CLAIM1);
    _seat.drip();
    assertEq(manager.balanceOf(address(_seat), currency0.toId()), 0);
    assertEq(manager.balanceOf(address(_seat), currency1.toId()), 0);
    _assertDonated(_CLAIM0, _CLAIM1);
  }

  function test_Drip_WhenRentCarriesOver() external {
    _addLiquidity(-60, 60);
    _seatTerm(_RENT);
    vm.warp(block.timestamp + _TERM / 2);
    _seat.drip();
    vm.warp(block.timestamp + _TERM / 2);

    _seatTerm(2 * _RENT);
    vm.warp(block.timestamp + _TERM / 2);
    _seat.drip();
    assertEq(_escrow(), _RENT, 'half of the second rent is left');
    _assertDonated(0, 2 * _RENT);

    vm.warp(block.timestamp + _TERM / 2);
    _seat.drip();
    assertEq(_escrow(), 0);
    _assertDonated(0, 3 * _RENT);
  }

  function test_UnlockCallback_WhenTheCallerIsNotThePoolManager() external {
    vm.expectRevert(ImmutableState.NotPoolManager.selector);
    _seat.unlockCallback(abi.encode(0, 0, 1));
  }

  /// @notice Mints claims to the auction, as the hook does with the unseated fee, and pays for them
  function unlockCallback(bytes calldata) external returns (bytes memory) {
    _mintClaim(currency0, _CLAIM0);
    _mintClaim(currency1, _CLAIM1);
    return '';
  }

  function _mintClaim(Currency _currency, uint256 _amount) internal {
    manager.mint(address(_seat), _currency.toId(), _amount);
    manager.sync(_currency);
    _currency.transfer(address(manager), _amount);
    manager.settle();
  }

  function _seatTerm(uint256 _rent) internal {
    _seat.bid(_rent);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle();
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
