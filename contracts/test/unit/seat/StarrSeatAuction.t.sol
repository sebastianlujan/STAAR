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
    assertEq(_seat.MANAGER_FEE_CAP(), 500);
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

  function test_WhenTheBidIsBelowTheNotchFloor(uint8 _notch) external {
    _notch = uint8(bound(_notch, 0, 11));
    _reader.setRisk(_basket, _notch, false);
    uint256 _floor = _config().minRent[_notch];
    _expectBidRevert(_alice, _floor - 1, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_alice, _floor);
    assertEq(_seat.auction().amount, _floor);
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

  function test_WhenARefundIsWithdrawn() external {
    _bid(_alice, 100);
    _bid(_bob, 105);
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.RefundWithdrawn(_alice, 100);
    vm.prank(_alice);
    _seat.withdrawRefund();
    assertEq(_usdg.balanceOf(_alice), _FUNDS);
    assertEq(_seat.refunds(_alice), 0);
    vm.prank(_alice);
    _seat.withdrawRefund();
    assertEq(_usdg.balanceOf(_alice), _FUNDS);
    assertEq(_usdg.balanceOf(address(_seat)), 105);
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

  function test_WhenATermIsActive() external {
    _seatAlice();
    vm.warp(block.timestamp + _TERM - 1);
    _expectBidRevert(_bob, 100, IStarrSeatAuction.StarrSeatAuction_TermActive.selector);
  }

  function test_WhenSettlingWithoutAnAuction() external {
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_NoAuction.selector);
    _seat.settle();
  }

  function test_WhenSettlingBeforeTheEnd() external {
    _bid(_alice, 100);
    vm.warp(block.timestamp + _AUCTION - 1);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_AuctionNotEnded.selector);
    _seat.settle();
  }

  function test_WhenSettlingAfterTheEnd() external {
    _bid(_alice, 100);
    _bid(_bob, 105);
    vm.warp(block.timestamp + _AUCTION);
    uint40 _termEnd = uint40(block.timestamp) + _TERM;
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Settled(_bob, 105, _termEnd);
    vm.prank(makeAddr('anyone'));
    _seat.settle();
    assertEq(abi.encode(_seat.term()), abi.encode(IStarrSeatAuction.Term(_bob, _seat.MANAGER_FEE_CAP(), _termEnd)));
    assertEq(uint256(vm.load(address(_seat), bytes32(uint256(16)))), 105, '_rent at slot 16');
    assertEq(abi.encode(_seat.auction()), abi.encode(IStarrSeatAuction.Auction(address(0), 0, 0)));
    assertEq(_usdg.balanceOf(address(_seat)), 205);
  }

  function test_WhenTheTermHasEnded() external {
    _seatAlice();
    vm.warp(block.timestamp + _TERM);
    _reader.setRisk(_basket, 2, false);
    _expectBidRevert(_bob, 299, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_bob, 300);
    assertEq(_seat.auction().bidder, _bob);
    assertEq(_seat.auction().end, block.timestamp + _AUCTION);
  }

  function test_WhenCallingARemovedAdminSelector() external {
    bytes[5] memory _calls = [
      abi.encodeWithSignature('owner()'),
      abi.encodeWithSignature('transferOwnership(address)', _alice),
      abi.encodeWithSignature('setConfig(uint64,uint64,uint64,uint16)', 1, 1, 1, 1),
      abi.encodeWithSignature('setMarket(uint256,uint256,address)', 0, 1, _alice),
      abi.encodeWithSignature('setMarket(address)', _alice)
    ];
    for (uint256 _i; _i < _calls.length; ++_i) {
      (bool _ok,) = address(_seat).call(_calls[_i]);
      assertFalse(_ok);
    }
  }

  function test_WhenTheCallerIsNotTheManagerOfAnActiveTerm() external {
    _expectRateRevert(_alice, 0, IStarrSeatAuction.StarrSeatAuction_NotManager.selector);
    _seatAlice();
    _expectRateRevert(_bob, 0, IStarrSeatAuction.StarrSeatAuction_NotManager.selector);
    vm.warp(block.timestamp + _TERM);
    _expectRateRevert(_alice, 0, IStarrSeatAuction.StarrSeatAuction_NotManager.selector);
  }

  function test_WhenTheManagerSetsARateAboveTheCap() external {
    _seatAlice();
    _expectRateRevert(_alice, 501, IStarrSeatAuction.StarrSeatAuction_RateTooHigh.selector);
  }

  function test_WhenTheManagerSetsARateWithinTheCap(uint24 _rate) external {
    _rate = uint24(bound(_rate, 0, 500));
    _seatAlice();
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.RateSet(_alice, _rate);
    vm.prank(_alice);
    _seat.setRate(_rate);
    assertEq(_seat.term().rate, _rate);
    _assertSeat(_alice, _rate);
  }

  function test_WhenNoTermIsActive() external {
    _assertSeat(address(_seat), 500);
    _seatAlice();
    _assertSeat(_alice, 500);
    vm.warp(block.timestamp + _TERM);
    _assertSeat(address(_seat), 500);
  }

  function test_WhenATermIsSettledAfterUndonatedRent() external {
    _seatAlice();
    vm.warp(block.timestamp + _TERM);
    _bid(_bob, 300);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle();
    assertEq(_slot(16), 300, '_rent');
    assertEq(_slot(17), 0, '_rentDonated');
    assertEq(_slot(18), 100, '_carry');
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

  function _expectRateRevert(address _who, uint24 _rate, bytes4 _error) internal {
    vm.prank(_who);
    vm.expectRevert(_error);
    _seat.setRate(_rate);
  }

  function _assertSeat(address _beneficiary, uint24 _rate) internal view {
    (address _who, uint24 _seated) = _seat.seat();
    assertEq(_who, _beneficiary);
    assertEq(_seated, _rate);
  }

  function _slot(uint256 _index) internal view returns (uint256) {
    return uint256(vm.load(address(_seat), bytes32(_index)));
  }

  function _seatAlice() internal {
    _bid(_alice, 100);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle();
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
