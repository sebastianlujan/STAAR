// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {TestERC20} from '@uniswap/v4-core/src/test/TestERC20.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {StarrSeatAuction} from 'contracts/StarrSeatAuction.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskGrader} from 'interfaces/IRiskGrader.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

contract UnitStarrSeatAuction is Test {
  uint40 internal constant _AUCTION = 15 minutes;
  uint40 internal constant _TERM = 1 days;
  uint256 internal constant _FUNDS = 1e9;
  // 4 per 1-hour window, so a 1-day term's 24 tips, 96, stay below the lowest floor, 100
  uint256 internal constant _TIP = 4;
  uint256 internal constant _RENT = 1_000_000;

  address internal _poolManager = makeAddr('poolManager');
  address internal _basket = makeAddr('basket');
  address internal _hook = makeAddr('hook');
  address internal _alice = makeAddr('alice');
  address internal _bob = makeAddr('bob');
  address internal _keeper = makeAddr('keeper');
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

  function test_WhenATermsKeeperTipsAreNotBelowTheLowestFloor() external {
    IStarrSeatAuction.Config memory _c = _config();
    // 24 tips of 4 in a 1-day term, 96, against the lowest floor
    _c.minRent[0] = 96;
    _expectInvalid(_c);
    _c.minRent[0] = 97;
    _deploy(_c);
    // A 2-day term drains its rent in 48 windows, 192
    _c = _config();
    _c.termDuration = 2 days;
    _expectInvalid(_c);
  }

  function test_WhenTheConfigIsValid() external view {
    assertEq(_seat.HOOK(), _hook);
    assertEq(_seat.AUCTION_DURATION(), _AUCTION);
    assertEq(_seat.TERM_DURATION(), _TERM);
    assertEq(_seat.KEEPER_TIP(), _TIP);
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

  function test_FrozenWinnerCanActivateIfHealthyBeforeDeadline() external {
    _bid(_alice, 100);
    uint256 _end = _seat.auction(_basket).end;
    vm.warp(_end);
    _reader.setRisk(_basket, 0, true);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_Frozen.selector);
    _seat.settle(_basket);
    _reader.setRisk(_basket, 0, false);
    vm.warp(_end + _seat.ACTIVATION_WINDOW() - 1);
    _seat.settle(_basket);
    assertEq(_seat.manager(_basket), _alice);
    assertEq(_seat.refunds(_alice), 0);
  }

  function test_ExpiryRefundsOnceEvenWithAnUnavailableOracle() external {
    _seatAlice();
    vm.warp(block.timestamp + _TERM);
    uint256 _previousRent = _seatSlot(_basket, 3);
    _bid(_bob, 100);
    vm.warp(uint256(_seat.auction(_basket).end) + _seat.ACTIVATION_WINDOW());
    vm.mockCallRevert(address(_reader), abi.encodeWithSelector(IRiskReader.riskOf.selector), bytes('offline'));
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.AuctionExpired(_basket, _bob, 100);
    _seat.settle(_basket);
    assertEq(_seat.auction(_basket).bidder, address(0));
    assertEq(_seat.refunds(_bob), 100);
    assertEq(_seatSlot(_basket, 3), _previousRent);
    assertEq(_seat.term(_basket).manager, _alice);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_NoAuction.selector);
    _seat.settle(_basket);
    uint256 _before = _usdg.balanceOf(_bob);
    vm.prank(_bob);
    _seat.withdrawRefund();
    assertEq(_usdg.balanceOf(_bob), _before + 100);
    assertEq(_seat.refunds(_bob), 0);
    vm.clearMockedCalls();
    _initPool(_basket, 1 << 96);
    _bid(_alice, 100);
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
    assertEq(_seatSlot(_basket, 4), 0, 'rent paid');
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

  function test_WhenADripFindsNothingDue() external {
    vm.warp(1 days);
    vm.recordLogs();
    vm.prank(_keeper);
    _seat.drip(_basket);
    assertEq(_reader.pokedAt(_basket), block.timestamp, 'not poked');
    assertEq(vm.getRecordedLogs().length, 0, 'rent moved');
    assertEq(_usdg.balanceOf(_keeper), 0, 'tipped');
  }

  function test_WhenADripFindsRentDue() external {
    _seatAlice(_RENT);
    _mockLiquidity();
    // One hour into the term: 41_666 vested, the whole tip for a 1-hour window
    skip(1 hours);
    _expectDrip(41_666, _TIP);
    assertEq(_reader.pokedAt(_basket), block.timestamp, 'not poked');
    // Half an hour later: one 30-minute window of rent, 20_834 rounded up, and half the tip
    skip(30 minutes);
    _expectDrip(20_834, 2);
    assertEq(_usdg.balanceOf(_keeper), _TIP + 2, 'tips');
    assertEq(_seatSlot(_basket, 4), 41_666 + 20_834, 'rent paid counts the tips');
  }

  function test_WhenTheTipCoversTheDueRent() external {
    _seatAlice();
    _mockLiquidity();
    // One hour of a 100 rent is 4, all of it tip
    skip(1 hours);
    _expectDrip(4, 4);
    assertEq(_usdg.balanceOf(_keeper), 4);
  }

  function test_WhenDrippingOnAFrozenGrade() external {
    _seatAlice(_RENT);
    _mockLiquidity();
    _reader.setRisk(_basket, 0, true);
    skip(1 hours);
    _expectDrip(41_666, _TIP);
    assertEq(_reader.pokedAt(_basket), block.timestamp, 'not poked');
  }

  function test_WhenThePokeReverts() external {
    _seatAlice(_RENT);
    _mockLiquidity();
    vm.mockCallRevert(address(_reader), abi.encodeWithSelector(IRiskGrader.poke.selector), '');
    skip(1 hours);
    _expectDrip(41_666, _TIP);
  }

  function test_WhenADripComesAfterHoursIdle() external {
    _seatAlice(_RENT);
    _mockLiquidity();
    // Twelve hours of rent, uncapped, and the tip of one hour, the most one drip pays
    skip(12 hours);
    _expectDrip(_RENT / 2, _TIP);
    assertEq(_seatSlot(_basket, 4), _RENT / 2, 'rent paid');
  }

  function test_WhenTheCarryPaysOut() external {
    _seatAlice(_RENT);
    vm.warp(block.timestamp + _TERM);
    _bid(_bob, _RENT);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
    _mockLiquidity();
    // An hour of the new rent, 41_666, and the carry's share of the time since the last payout: all of it, since
    // nothing was ever paid out
    skip(1 hours);
    _expectDrip(41_666 + _RENT, _TIP);
    assertEq(_seatSlot(_basket, 5), 0, 'carry');
  }

  function test_WhenAnyoneButTheHookAccrues() external {
    vm.prank(_alice);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_NotHook.selector);
    _seat.accrue(_basket);
  }

  function test_WhenTheHookAccruesRentDue() external {
    _seatAlice(_RENT);
    _mockLiquidity();
    skip(1 hours);
    _mockSettle(41_666);
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Dripped(_basket, 41_666);
    vm.expectCall(_poolManager, abi.encodeCall(IPoolManager.donate, (_key(_basket), 0, 41_666, '')));
    vm.expectCall(_poolManager, abi.encodeCall(IPoolManager.sync, (Currency.wrap(address(_usdg)))));
    vm.expectCall(_poolManager, abi.encodeCall(IPoolManager.unlock, (abi.encode(false, _basket, 41_666))), 0);
    vm.prank(_hook);
    _seat.accrue(_basket);
    assertEq(_usdg.balanceOf(_poolManager), 41_666, 'rent not paid to the PoolManager');
    assertEq(_usdg.balanceOf(_hook), 0, 'tipped');
    assertEq(_seatSlot(_basket, 4), 41_666, 'rent paid');
    assertEq(_seatSlot(_basket, 6), block.timestamp, 'last payout');
  }

  function test_WhenTheHookAccruesTwiceInOneBlock() external {
    _seatAlice(_RENT);
    _mockLiquidity();
    skip(1 hours);
    _mockSettle(41_666);
    vm.startPrank(_hook);
    _seat.accrue(_basket);
    vm.recordLogs();
    _seat.accrue(_basket);
    vm.stopPrank();
    assertEq(vm.getRecordedLogs().length, 0, 'paid out twice');
    assertEq(_usdg.balanceOf(_poolManager), 41_666);
  }

  function test_WhenTheHookAccruesWithNoLiquidityInRange() external {
    _seatAlice(_RENT);
    vm.mockCall(_poolManager, abi.encodeWithSignature('extsload(bytes32)', _liquiditySlot()), abi.encode(0));
    skip(1 hours);
    vm.recordLogs();
    vm.prank(_hook);
    _seat.accrue(_basket);
    assertEq(vm.getRecordedLogs().length, 0, 'donated');
    assertEq(_seatSlot(_basket, 4), 41_666, 'rent paid');
    assertEq(_seatSlot(_basket, 5), 41_666, 'carry');
    assertEq(_seatSlot(_basket, 6), block.timestamp, 'last payout');
    assertEq(_usdg.balanceOf(address(_seat)), _RENT, 'escrow');
  }

  function test_WhenThePoolManagerCreditsLessThanTheRent() external {
    _seatAlice(_RENT);
    _mockLiquidity();
    skip(1 hours);
    _mockSettle(41_665);
    vm.prank(_hook);
    vm.expectRevert(IStarrSeatAuction.StarrSeatAuction_RentUnderpaid.selector);
    _seat.accrue(_basket);
  }

  function test_WhenReadingTheLVRRentWithNoAuctionOpen() external {
    // Exact ceilings of sigma^2 * L * sqrtP / 4 * 1 day / 365 days from python3 rationals, see the LVR ADR
    _expectLvr(0.3e18, 1e18, 1 << 96, 61_643_835_616_439);
    // 100 USDG (6 decimals) per 18-decimal basket: P = 1e-10, sqrtPriceX96 = floor(2^96 / 1e5)
    _expectLvr(0.8e18, 1e16, 792_281_625_142_643_375_935_439, 43_835_617);
    // The largest liquidity and price overflow no step
    _expectLvr(
      5e18,
      type(uint128).max,
      TickMath.MAX_SQRT_PRICE,
      107_480_578_704_040_866_666_226_367_332_846_450_562_461_067_262_312_777_941
    );
    _expectLvr(0, 1e18, 1 << 96, 0);
  }

  function test_WhenTheOpeningLVRRentIsBelowTheNotchFloor() external {
    // 61.64 rounds up to 62, under the notch 0 floor of 100
    _setLvr(0.3e18, 1e6);
    assertEq(_seat.lvrRent(_basket), 62);
    _expectBidRevert(_alice, 99, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_alice, 100);
  }

  function test_WhenTheOpeningLVRRentIsAboveTheNotchFloor() external {
    // 616.44 rounds up to 617, over the notch 0 floor of 100
    _setLvr(0.3e18, 1e7);
    _expectBidRevert(_alice, 616, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_alice, 617);
    assertEq(_seat.auction(_basket).amount, 617);
  }

  function test_WhenLiquidityIsAddedAfterTheOpeningBid() external {
    _setLvr(0.3e18, 1e7);
    _bid(_alice, 617);
    // Ten times the liquidity would make the live rent 6_165; the floor stays 5% over 617
    _setLiquidity(_basket, 1e8);
    assertEq(_seat.lvrRent(_basket), 617, 'snapshot');
    _expectBidRevert(_bob, 647, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_bob, 648);

    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
    vm.warp(block.timestamp + _TERM);
    assertEq(_seat.lvrRent(_basket), 6165, 'live');
    _expectBidRevert(_alice, 6164, IStarrSeatAuction.StarrSeatAuction_BidTooLow.selector);
    _bid(_alice, 6165);
  }

  function test_WhenSigmaOrLiquidityRises(
    uint256 _sigma,
    uint256 _sigmaRise,
    uint128 _liquidity,
    uint128 _liquidityRise,
    uint160 _sqrtPriceX96
  ) external {
    _sigma = bound(_sigma, 0, 10e18);
    _sigmaRise = bound(_sigmaRise, 0, 10e18 - _sigma);
    _liquidityRise = uint128(bound(_liquidityRise, 0, type(uint128).max - _liquidity));
    _initPool(_basket, uint160(bound(_sqrtPriceX96, TickMath.MIN_SQRT_PRICE, TickMath.MAX_SQRT_PRICE)));
    _setLvr(_sigma, _liquidity);
    uint256 _rent = _seat.lvrRent(_basket);
    _setLvr(_sigma + _sigmaRise, _liquidity);
    assertGe(_seat.lvrRent(_basket), _rent, 'sigma');
    _setLvr(_sigma, _liquidity + _liquidityRise);
    assertGe(_seat.lvrRent(_basket), _rent, 'liquidity');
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
    _setLiquidity(_b, 0);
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

  /// @dev Answers the seat's liquidity read of the basket's pool and accepts its unlock, without the donate callback
  function _mockLiquidity() internal {
    _setLiquidity(_basket, 1e18);
    vm.mockCall(_poolManager, abi.encodeWithSelector(IPoolManager.unlock.selector), abi.encode(bytes('')));
  }

  /// @dev The PoolManager slot of the basket's pool liquidity
  function _liquiditySlot() internal view returns (bytes32) {
    return bytes32(uint256(StateLibrary._getPoolStateSlot(_key(_basket).toId())) + StateLibrary.LIQUIDITY_OFFSET);
  }

  /// @dev Accepts the seat's donate and sync, and answers its settle with `_paid`
  function _mockSettle(uint256 _paid) internal {
    vm.mockCall(_poolManager, abi.encodeWithSelector(IPoolManager.donate.selector), abi.encode(int256(0)));
    vm.mockCall(_poolManager, abi.encodeWithSelector(IPoolManager.sync.selector), '');
    vm.mockCall(_poolManager, abi.encodeWithSelector(IPoolManager.settle.selector), abi.encode(_paid));
  }

  /// @dev Answers the seat's in-range liquidity read of a basket's pool, as the PoolManager would
  function _setLiquidity(address _b, uint128 _liquidity) internal {
    bytes32 _slot = bytes32(uint256(StateLibrary._getPoolStateSlot(_key(_b).toId())) + StateLibrary.LIQUIDITY_OFFSET);
    vm.mockCall(_poolManager, abi.encodeWithSignature('extsload(bytes32)', _slot), abi.encode(uint256(_liquidity)));
  }

  /// @dev Sets the basket's sigma and its pool's in-range liquidity, the LVR rent's inputs besides the price
  function _setLvr(uint256 _sigma, uint128 _liquidity) internal {
    _reader.setSigma(_basket, _sigma);
    _setLiquidity(_basket, _liquidity);
  }

  /// @dev Expects the live LVR rent of the basket's pool at a sigma, liquidity and price
  function _expectLvr(uint256 _sigma, uint128 _liquidity, uint160 _sqrtPriceX96, uint256 _rent) internal {
    _initPool(_basket, _sqrtPriceX96);
    _setLvr(_sigma, _liquidity);
    assertEq(_seat.lvrRent(_basket), _rent);
  }

  /// @dev Drips as the keeper, expecting `_tip` of the `_due` rent paid to it and the rest donated
  function _expectDrip(uint256 _due, uint256 _tip) internal {
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Dripped(_basket, _due - _tip);
    vm.expectEmit(address(_seat));
    emit IStarrSeatAuction.Tipped(_basket, _keeper, _tip);
    bytes memory _unlock = abi.encodeCall(IPoolManager.unlock, (abi.encode(false, _basket, _due - _tip)));
    vm.expectCall(_poolManager, _unlock, _due == _tip ? 0 : 1);
    vm.prank(_keeper);
    _seat.drip(_basket);
  }

  /// @dev A word of a basket's seat: `_seats` is at slot 13, then auction (2 words), term, rent, rent paid, carry,
  ///      last payout
  function _seatSlot(address _b, uint256 _offset) internal view returns (uint256) {
    return uint256(vm.load(address(_seat), bytes32(uint256(keccak256(abi.encode(_b, uint256(13)))) + _offset)));
  }

  function _seatAlice() internal {
    _seatAlice(100);
  }

  function _seatAlice(uint256 _rent) internal {
    _bid(_alice, _rent);
    vm.warp(block.timestamp + _AUCTION);
    _seat.settle(_basket);
  }

  function _config() internal pure returns (IStarrSeatAuction.Config memory _c) {
    _c.auctionDuration = _AUCTION;
    _c.termDuration = _TERM;
    _c.keeperTip = _TIP;
    for (uint256 _n; _n < 12; ++_n) {
      _c.minRent[_n] = 100 * (_n + 1);
    }
  }

  function _key(address _b) internal view returns (PoolKey memory) {
    return PoolKey(Currency.wrap(_b), Currency.wrap(address(_usdg)), LPFeeLibrary.DYNAMIC_FEE_FLAG, 60, IHooks(_hook));
  }
}
