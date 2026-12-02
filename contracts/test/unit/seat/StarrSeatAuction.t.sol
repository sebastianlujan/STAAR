// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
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
    _seat = _deploy(_config());
    _initPool(_basket, 1 << 96);
    _reader.setRisk(_basket, 0, false);
    _fund(_alice);
    _fund(_bob);
  }

  function test_WhenAnAddressIsZeroOrADurationIsOutOfRange() external {
    IStarrSeatAuction.Config memory _c = _config();
    Currency _quote = Currency.wrap(address(_usdg));
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    new StarrSeatAuction(IPoolManager(address(0)), _reader, _hook, _quote, 60, _c);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    new StarrSeatAuction(IPoolManager(_poolManager), IRiskReader(address(0)), _hook, _quote, 60, _c);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    new StarrSeatAuction(IPoolManager(_poolManager), _reader, address(0), _quote, 60, _c);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    new StarrSeatAuction(IPoolManager(_poolManager), _reader, _hook, Currency.wrap(address(0)), 60, _c);
    _c.auctionDuration = 0;
    _expectInvalid(_c);
    _c = _config();
    _c.termDuration = 0;
    _expectInvalid(_c);
    _c.termDuration = 365 days + 1;
    _expectInvalid(_c);
    _c = _config();
    _c.auctionDuration = 365 days + 1;
    _expectInvalid(_c);
  }

  function test_WhenMinRentStartsAtZeroOrDecreases() external {
    IStarrSeatAuction.Config memory _c = _config();
    _c.minRent[0] = 0;
    _expectInvalid(_c);
    _c = _config();
    _c.minRent[7] = _c.minRent[6] - 1;
    _expectInvalid(_c);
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

  function test_WhenTheBasketsPoolIsNotInitialized() external {
    address _other = makeAddr('other');
    _reader.setRisk(_other, 0, false);
    _initPool(_other, 0);
    vm.prank(_alice);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_PoolNotInitialized.selector);
    _seat.bid(_other, 1000);
  }

  function test_WhenTheBasketIsFrozenOrNeverPoked() external {
    address _unpoked = makeAddr('unpoked');
    _initPool(_unpoked, 1 << 96);
    vm.prank(_alice);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
    _seat.bid(_unpoked, 1000);
    _reader.setRisk(_basket, 3, true);
    _expectBidRevert(_alice, 1000, IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
  }

  function test_WhenTheBidIsBelowTheNotchFloor(uint8 _notch) external {
    _notch = uint8(bound(_notch, 0, 11));
    _reader.setRisk(_basket, _notch, false);
    uint256 _floor = _config().minRent[_notch];
    _expectBidRevert(_alice, _floor - 1, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_alice, _floor);
    assertEq(_seat.auction(_basket).amount, _floor);
  }

  function test_WhenTheFirstBidClearsTheFloor() external {
    _expectBidRevert(_alice, 99, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    uint40 _end = uint40(block.timestamp) + _AUCTION;
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.BidPlaced(_basket, _alice, 100, _end);
    _bid(_alice, 100);
    assertEq(abi.encode(_seat.auction(_basket)), abi.encode(IStarrSeatAuction.Auction(_alice, _end, 100)));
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
    assertEq(_seat.auction(_basket).bidder, _bob);
    assertEq(_seat.auction(_basket).amount, 105);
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
    uint40 _end = _seat.auction(_basket).end;
    vm.warp(_end - 5 minutes);
    _bid(_bob, 105);
    assertEq(_seat.auction(_basket).end, _end, 'exactly 5 minutes left does not extend');
    vm.warp(_end - 1 minutes);
    _bid(_alice, 111);
    assertEq(_seat.auction(_basket).end, block.timestamp + 5 minutes);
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
    _seat.settle(_basket);
  }

  function test_WhenSettlingBeforeTheEnd() external {
    _bid(_alice, 100);
    vm.warp(block.timestamp + _AUCTION - 1);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_AuctionNotEnded.selector);
    _seat.settle(_basket);
  }

  function test_WhenSettlingAfterTheEnd() external {
    _bid(_alice, 100);
    _bid(_bob, 105);
    vm.warp(block.timestamp + _AUCTION);
    uint40 _termEnd = uint40(block.timestamp) + _TERM;
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Settled(_basket, _bob, 105, _termEnd);
    vm.prank(makeAddr('anyone'));
    _seat.settle(_basket);
    assertEq(abi.encode(_seat.term(_basket)), abi.encode(IStarrSeatAuction.Term(_bob, _termEnd)));
    assertEq(_seatSlot(_basket, 3), 105, 'rent');
    assertEq(abi.encode(_seat.auction(_basket)), abi.encode(IStarrSeatAuction.Auction(address(0), 0, 0)));
    assertEq(_usdg.balanceOf(address(_seat)), 205);
  }

  function test_WhenTheTermHasEnded() external {
    _seatAlice();
    vm.warp(block.timestamp + _TERM);
    _reader.setRisk(_basket, 2, false);
    _expectBidRevert(_bob, 299, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_bob, 300);
    assertEq(_seat.auction(_basket).bidder, _bob);
    assertEq(_seat.auction(_basket).end, block.timestamp + _AUCTION);
  }

  function test_WhenCallingARemovedAdminSelector() external {
    bytes[8] memory _calls = [
      abi.encodeWithSignature('setRate(uint24)', 0),
      abi.encodeWithSignature('MANAGER_FEE_CAP()'),
      abi.encodeWithSignature('seat()'),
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

  function test_WhenReadingTheManager() external {
    assertEq(_seat.manager(_basket), address(0));
    _bid(_alice, 100);
    assertEq(_seat.manager(_basket), address(0), 'not seated while bidding');
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
    assertEq(_seat.manager(_basket), _alice);
    vm.warp(block.timestamp + _TERM - 1);
    assertEq(_seat.manager(_basket), _alice);
    vm.warp(block.timestamp + 1);
    assertEq(_seat.manager(_basket), address(0));
  }

  function test_WhenATermIsSettledAfterUndonatedRent() external {
    _seatAlice();
    vm.warp(block.timestamp + _TERM);
    _bid(_bob, 300);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
    assertEq(_seatSlot(_basket, 3), 300, 'rent');
    assertEq(_seatSlot(_basket, 4), 0, 'rent donated');
    assertEq(_seatSlot(_basket, 5), 100, 'carry');
  }

  function test_WhenTwoBasketsRunSideBySide() external {
    address _other = makeAddr('other');
    _initPool(_other, 1 << 96);
    _reader.setRisk(_other, 11, false);
    _seatAlice();
    uint40 _termEnd = _seat.term(_basket).end;

    // The other basket's auction opens during the first one's term, at its own notch floor
    vm.prank(_bob);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _seat.bid(_other, 1199);
    vm.prank(_bob);
    _seat.bid(_other, 1200);
    assertEq(_seat.auction(_basket).bidder, address(0), 'auction of the basket');
    assertEq(_seat.manager(_other), address(0), 'manager of the other basket');

    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_other);
    assertEq(_seat.manager(_basket), _alice);
    assertEq(_seat.manager(_other), _bob);
    assertEq(_seat.term(_basket).end, _termEnd, 'term of the basket');
    assertEq(_seat.term(_other).end, block.timestamp + _TERM);
    assertEq(_seatSlot(_basket, 3), 100, 'rent of the basket');
    assertEq(_seatSlot(_other, 3), 1200, 'rent of the other basket');
  }

  function _deploy(IStarrSeatAuction.Config memory _c) internal returns (StarrSeatAuction) {
    return new StarrSeatAuction(IPoolManager(_poolManager), _reader, _hook, Currency.wrap(address(_usdg)), 60, _c);
  }

  function _expectInvalid(IStarrSeatAuction.Config memory _c) internal {
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_InvalidConfig.selector);
    _deploy(_c);
  }

  /// @dev Answers the seat's slot0 read of a basket's pool, as the PoolManager would; a zero price is uninitialized
  function _initPool(address _b, uint160 _sqrtPriceX96) internal {
    bytes32 _slot = StateLibrary._getPoolStateSlot(_key(_b).toId());
    vm.mockCall(
      _poolManager, abi.encodeWithSignature('extsload(bytes32)', _slot), abi.encode(bytes32(uint256(_sqrtPriceX96)))
    );
  }

  function _fund(address _who) internal {
    _usdg.mint(_who, _FUNDS);
    vm.prank(_who);
    _usdg.approve(address(_seat), _FUNDS);
  }

  function _bid(address _who, uint256 _amount) internal {
    vm.prank(_who);
    _seat.bid(_basket, _amount);
  }

  function _expectBidRevert(address _who, uint256 _amount, bytes4 _error) internal {
    vm.prank(_who);
    vm.expectRevert(_error);
    _seat.bid(_basket, _amount);
  }

  /// @dev A word of a basket's seat: `_seats` is at slot 13, then auction (2 words), term, rent, rent donated, carry
  function _seatSlot(address _b, uint256 _offset) internal view returns (uint256) {
    return uint256(vm.load(address(_seat), bytes32(uint256(keccak256(abi.encode(_b, uint256(13)))) + _offset)));
  }

  function _seatAlice() internal {
    _bid(_alice, 100);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
  }

  function _config() internal pure returns (IStarrSeatAuction.Config memory _c) {
    _c.auctionDuration = _AUCTION;
    _c.termDuration = _TERM;
    for (uint256 _n; _n < 12; ++_n) {
      _c.minRent[_n] = 100 * (_n + 1);
    }
  }

  function _key(address _b) internal view returns (PoolKey memory) {
    return PoolKey(Currency.wrap(_b), Currency.wrap(address(_usdg)), LPFeeLibrary.DYNAMIC_FEE_FLAG, 60, IHooks(_hook));
  }
}
