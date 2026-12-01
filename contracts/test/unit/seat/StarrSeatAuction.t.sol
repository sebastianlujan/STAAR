// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {TestERC20} from '@uniswap/v4-core/src/test/TestERC20.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {StarrSeatAuction} from 'contracts/StarrSeatAuction.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrSeatAuction is Test {
  uint40 internal constant _AUCTION = 15 minutes;
  uint40 internal constant _TERM = 1 days;
  uint256 internal constant _FUNDS = 1e9;

  address internal _poolManager = makeAddr('poolManager');
  address internal _basket = makeAddr('basket');
  address internal _hook = makeAddr('hook');
  address internal _alice = makeAddr('alice');
  address internal _bob = makeAddr('bob');
  MockRiskReader internal _reader = new MockRiskReader();
  TestERC20 internal _usdg = new TestERC20(0);
  StarrSeatAuction internal _seat;

  function setUp() public {
    _seat = _deploy(_basket);
    _reader.setRisk(_basket, 0, false);
    _fund(_alice);
    _fund(_bob);
  }

  function test_WhenAnAddressIsZeroOrADurationIsOutOfRange() external {
    IStarrSeatAuction.Config memory _c = _config();
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    new StarrSeatAuction(IPoolManager(address(0)), _reader, _basket, _key(), _c);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    new StarrSeatAuction(IPoolManager(_poolManager), IRiskReader(address(0)), _basket, _key(), _c);
    _expectInvalid(address(0), _key(), _c);
    PoolKey memory _k = _key();
    _k.hooks = IHooks(address(0));
    _expectInvalid(_basket, _k, _c);
    _k = _key();
    _k.currency1 = Currency.wrap(address(0));
    _expectInvalid(_basket, _k, _c);
    _c.auctionDuration = 0;
    _expectInvalid(_basket, _key(), _c);
    _c = _config();
    _c.termDuration = 0;
    _expectInvalid(_basket, _key(), _c);
    _c.termDuration = 365 days + 1;
    _expectInvalid(_basket, _key(), _c);
    _c = _config();
    _c.auctionDuration = 365 days + 1;
    _expectInvalid(_basket, _key(), _c);
  }

  function test_WhenMinRentStartsAtZeroOrDecreases() external {
    IStarrSeatAuction.Config memory _c = _config();
    _c.minRent[0] = 0;
    _expectInvalid(_basket, _key(), _c);
    _c = _config();
    _c.minRent[7] = _c.minRent[6] - 1;
    _expectInvalid(_basket, _key(), _c);
  }

  function test_WhenTheConfigIsValid() external view {
    assertEq(_seat.HOOK(), _hook);
    assertEq(_seat.AUCTION_DURATION(), _AUCTION);
    assertEq(_seat.TERM_DURATION(), _TERM);
    for (uint8 _n; _n < 12; ++_n) {
      assertEq(_seat.minRent(_n), _config().minRent[_n]);
    }
    assertEq(_seat.minRent(12), _seat.minRent(11));
    assertEq(_seat.minRent(255), _seat.minRent(11));
  }

  function test_WhenTheBasketIsFrozenOrNeverPoked() external {
    StarrSeatAuction _unpoked = _deploy(makeAddr('unpoked'));
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
    _unpoked.bid(1000);
    _reader.setRisk(_basket, 3, true);
    _expectBidRevert(_alice, 1000, IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
  }

  function test_WhenTheFirstBidClearsTheFloor() external {
    _expectBidRevert(_alice, 99, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    uint40 _end = uint40(block.timestamp) + _AUCTION;
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.BidPlaced(_alice, 100, _end);
    _bid(_alice, 100);
    assertEq(abi.encode(_seat.auction()), abi.encode(IStarrSeatAuction.Auction(_alice, _end, 100)));
    assertEq(_usdg.balanceOf(address(_seat)), 100);
    assertEq(_usdg.balanceOf(_alice), _FUNDS - 100);
  }

  function test_WhenABidIsUnderFivePercentOverTheHighBid() external {
    _bid(_alice, 100);
    _expectBidRevert(_bob, 104, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
  }

  function test_WhenABidIsAtLeastFivePercentOverTheHighBid() external {
    _bid(_alice, 100);
    _bid(_bob, 105);
    assertEq(_seat.auction().bidder, _bob);
    assertEq(_seat.auction().amount, 105);
    assertEq(_seat.refunds(_alice), 100);
    assertEq(_usdg.balanceOf(address(_seat)), 205);
  }

  function test_WhenABidLandsInTheLastFiveMinutes() external {
    _bid(_alice, 100);
    uint40 _end = _seat.auction().end;
    vm.warp(_end - 5 minutes);
    _bid(_bob, 105);
    assertEq(_seat.auction().end, _end, 'exactly 5 minutes left does not extend');
    vm.warp(_end - 1 minutes);
    _bid(_alice, 111);
    assertEq(_seat.auction().end, block.timestamp + 5 minutes);
  }

  function test_WhenABidComesAfterTheEnd() external {
    _bid(_alice, 100);
    vm.warp(block.timestamp + _AUCTION);
    _expectBidRevert(_bob, 105, IStarrSeatAuction.StarrSeatAuction_AuctionEnded.selector);
  }

  function _deploy(address _b) internal returns (StarrSeatAuction) {
    return new StarrSeatAuction(IPoolManager(_poolManager), _reader, _b, _key(), _config());
  }

  function _expectInvalid(address _b, PoolKey memory _k, IStarrSeatAuction.Config memory _c) internal {
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    new StarrSeatAuction(IPoolManager(_poolManager), _reader, _b, _k, _c);
  }

  function _fund(address _who) internal {
    _usdg.mint(_who, _FUNDS);
    vm.prank(_who);
    _usdg.approve(address(_seat), _FUNDS);
  }

  function _bid(address _who, uint256 _amount) internal {
    vm.prank(_who);
    _seat.bid(_amount);
  }

  function _expectBidRevert(address _who, uint256 _amount, bytes4 _error) internal {
    vm.prank(_who);
    vm.expectRevert(_error);
    _seat.bid(_amount);
  }

  function _config() internal pure returns (IStarrSeatAuction.Config memory _c) {
    _c.auctionDuration = _AUCTION;
    _c.termDuration = _TERM;
    for (uint256 _n; _n < 12; ++_n) {
      _c.minRent[_n] = 100 * (_n + 1);
    }
  }

  function _key() internal view returns (PoolKey memory) {
    return PoolKey(
      Currency.wrap(address(0x1000)), Currency.wrap(address(_usdg)), LPFeeLibrary.DYNAMIC_FEE_FLAG, 60, IHooks(_hook)
    );
  }
}
