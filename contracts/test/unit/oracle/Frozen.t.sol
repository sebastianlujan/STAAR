// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {FixedBasket} from 'contracts/FixedBasket.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskGrader} from 'interfaces/IRiskGrader.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockStockToken} from 'test/utils/mocks/MockStockToken.sol';

contract UnitFrozen is Test {
  // 20_500 is a Monday
  uint40 internal constant _MON = 20_500;
  uint40 internal constant _HYSTERESIS = 5 days;

  address internal _owner = makeAddr('owner');
  MockStockToken internal _token = new MockStockToken();
  MockAggregator internal _market = new MockAggregator(8);
  MockAggregator internal _feed = new MockAggregator(8);
  StarrRiskOracle internal _oracle;
  FixedBasket internal _basket;
  uint80 internal _lastId;

  function setUp() public {
    _oracle =
      new StarrRiskOracle(_owner, address(_market), IStarrRiskOracle.Params(0.97e18, _HYSTERESIS, 0, 4e18, 1e18));
    vm.prank(_owner);
    _oracle.setAsset(address(_token), address(_feed), false);
    address[] memory _tokens = new address[](1);
    _tokens[0] = address(_token);
    uint256[] memory _units = new uint256[](1);
    _units[0] = 1;
    _basket = new FixedBasket(_tokens, _units);
  }

  function test_WhenALegIsPaused() external {
    _sampleDays(_MON, 3);
    _token.setPaused(true);
    _assertFrozen(true);
  }

  function test_WhenALegOracleIsPaused() external {
    _sampleDays(_MON, 3);
    _token.setOraclePaused(true);
    _assertFrozen(true);
  }

  function test_WhenAFlagReadReverts() external {
    _sampleDays(_MON, 3);
    _token.setMode(MockStockToken.Mode.Revert);
    _assertFrozen(true);
  }

  function test_WhenAFlagReadReturnsGarbage() external {
    _sampleDays(_MON, 3);
    _token.setMode(MockStockToken.Mode.Garbage);
    _assertFrozen(true);
  }

  function test_WhenAFlagReadBurnsAllGas() external {
    _sampleDays(_MON, 3);
    _token.setMode(MockStockToken.Mode.Burn);
    _assertFrozen(true);
  }

  function test_WhenAFeedIs25HoursOldOnAWednesday() external {
    _sampleDays(_MON, 3);
    _setUpdatedAt(block.timestamp - 25 hours);
    _assertFrozen(false);
  }

  function test_WhenAFeedIsOver25HoursOldOnAWednesday() external {
    _sampleDays(_MON, 3);
    _setUpdatedAt(block.timestamp - 25 hours - 1);
    _assertFrozen(true);
  }

  function test_WhenAFeedIs73HoursOldOnAMonday() external {
    // Thursday, Friday, Monday
    _sampleDays(_MON - 4, 3);
    assertEq(_oracle.lastDay(), _MON);
    _setUpdatedAt(block.timestamp - 73 hours);
    _assertFrozen(false);
  }

  function test_WhenAFeedIsOver73HoursOldOnAMonday() external {
    _sampleDays(_MON - 4, 3);
    _setUpdatedAt(block.timestamp - 73 hours - 1);
    _assertFrozen(true);
  }

  function test_WhenAFeedHasNoLatestRound() external {
    _sampleDays(_MON, 3);
    // An empty round reverts on read, like a proxy without data
    _setUpdatedAt(0);
    _assertFrozen(true);
  }

  function test_WhenTheMarketFeedIsOver25HoursOldOnAWednesday() external {
    _sampleDays(_MON, 3);
    _setMarketUpdatedAt(block.timestamp - 25 hours - 1);
    _assertFrozen(true);
    _setMarketUpdatedAt(block.timestamp - 60);
    _assertFrozen(false);
  }

  function test_WhenTheMarketFeedHasNoLatestRound() external {
    _sampleDays(_MON, 3);
    _setMarketUpdatedAt(0);
    _assertFrozen(true);
  }

  function test_WhenSamplingIsOneReadyDayBehind() external {
    _sampleDays(_MON, 3);
    vm.warp(_oracle.gridTime(_MON + 3));
    _setUpdatedAt(block.timestamp - 60);
    _assertFrozen(false);
  }

  function test_WhenSamplingIsTwoReadyDaysBehind() external {
    _sampleDays(_MON, 3);
    vm.warp(_oracle.gridTime(_MON + 4));
    _setUpdatedAt(block.timestamp - 60);
    _assertFrozen(true);
  }

  function test_WhenALegIsNotRegistered() external {
    _sampleDays(_MON, 3);
    address[] memory _tokens = new address[](2);
    _tokens[0] = address(_token);
    _tokens[1] = makeAddr('ghost');
    uint256[] memory _units = new uint256[](2);
    _units[0] = 1;
    _units[1] = 1;
    _basket = new FixedBasket(_tokens, _units);
    _assertFrozen(true);
  }

  function test_WhenTheMarketHasNoSamples() external {
    // One sample only sets the references, so no return counts yet
    _sampleDays(_MON, 1);
    _assertFrozen(true);
  }

  function test_WhenALegHasNoSamples() external {
    _sampleDays(_MON, 3);
    MockStockToken _fresh = new MockStockToken();
    MockAggregator _freshFeed = new MockAggregator(8);
    vm.prank(_owner);
    _oracle.setAsset(address(_fresh), address(_freshFeed), false);
    address[] memory _tokens = new address[](1);
    _tokens[0] = address(_fresh);
    uint256[] memory _units = new uint256[](1);
    _units[0] = 1;
    _basket = new FixedBasket(_tokens, _units);
    _freshFeed.setRound(_lastId, 100e8, block.timestamp - 60);
    _assertFrozen(true);
  }

  function test_WhenAFrozenBasketRecovers() external {
    _sampleDays(_MON, 3);
    _token.setPaused(true);
    _assertFrozen(true);
    _token.setPaused(false);
    _assertFrozen(false);
  }

  function test_WhenAFrozenBasketIsPoked() external {
    _sampleDays(_MON, 3);
    _oracle.poke(address(_basket));
    (uint8 _applied,) = _oracle.riskOf(address(_basket));
    // 1% daily moves annualize to about 16%: band B (4), plus one for a history under 30 samples
    assertEq(_applied, 5);
    (uint256 _sigma,) = _oracle.basketSigma(address(_basket));
    assertGt(_sigma, 0.12e18);

    _token.setPaused(true);
    vm.expectEmit(address(_oracle));
    emit IRiskGrader.Poked(address(_basket), 5, true, _sigma);
    _oracle.poke(address(_basket));
    (uint8 _notch, bool _frozen) = _oracle.riskOf(address(_basket));
    assertEq(_notch, 5);
    assertTrue(_frozen);
  }

  function test_WhenAWednesdayGradeIs25HoursOld() external {
    _sampleDays(_MON, 3);
    _assertFrozen(false);
    skip(25 hours);
    _assertRead(false);
    skip(1);
    _assertRead(true);
  }

  function test_WhenAFridayEveningGradeIsReadOnMonday() external {
    // Thursday, then Friday at 21:05
    _sampleDays(_MON - 4, 2);
    _assertFrozen(false);
    skip(73 hours);
    assertEq(block.timestamp / 1 days, _MON);
    _assertRead(false);
    skip(1);
    _assertRead(true);
  }

  function test_WhenAStaleGradeIsPokedAgain() external {
    _sampleDays(_MON, 3);
    _assertFrozen(false);
    skip(25 hours + 1);
    _assertRead(true);
    _setUpdatedAt(block.timestamp - 60);
    _setMarketUpdatedAt(block.timestamp - 60);
    _assertFrozen(false);
  }

  /// @dev Pokes and checks the stored flag; the basket must also be readable through `riskOf`
  function _assertFrozen(bool _expected) internal {
    _oracle.poke(address(_basket));
    _assertRead(_expected);
  }

  /// @dev Checks the flag `riskOf` returns, without poking
  function _assertRead(bool _expected) internal view {
    (, bool _frozen) = _oracle.riskOf(address(_basket));
    assertEq(_frozen, _expected);
  }

  function _setUpdatedAt(uint256 _updatedAt) internal {
    _feed.setRound(_lastId, 100e8, _updatedAt);
  }

  function _setMarketUpdatedAt(uint256 _updatedAt) internal {
    _market.setRound(_lastId, 100e8, _updatedAt);
  }

  /// @dev Samples `_count` consecutive weekdays from `_first`, a weekday, leaving the clock on the last grid time
  function _sampleDays(uint40 _first, uint256 _count) internal {
    uint40 _d = _first;
    for (uint256 _i; _i < _count; ++_i) {
      // (d + 4) % 7 is 6 on Saturday and 0 on Sunday
      if ((_d + 4) % 7 == 6) _d += 2;
      else if ((_d + 4) % 7 == 0) _d += 1;
      vm.warp(_oracle.gridTime(_d));
      _lastId = uint80((1 << 64) | (_i + 1));
      // Small alternating moves give both series a positive variance
      int256 _answer = _i % 2 == 0 ? int256(100e8) : int256(101e8);
      _market.setRound(_lastId, _answer, block.timestamp - 60);
      _feed.setRound(_lastId, _answer, block.timestamp - 60);
      uint80[] memory _hints = new uint80[](2);
      _hints[0] = _lastId;
      _hints[1] = _lastId;
      _oracle.sample(_hints);
      ++_d;
    }
  }
}
