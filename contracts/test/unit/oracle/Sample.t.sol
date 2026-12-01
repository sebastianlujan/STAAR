// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';

contract UnitSample is Test {
  // 20_500 is a Monday, so 20_497 is a Friday and 20_507 the next Monday
  uint40 internal constant _MON = 20_500;
  uint40 internal constant _FRI = 20_497;

  address internal _owner = makeAddr('owner');
  MockAggregator internal _market = new MockAggregator(8);
  MockAggregator internal _feedA = new MockAggregator(8);
  MockAggregator internal _feedB = new MockAggregator(8);
  StarrRiskOracle internal _oracle;

  function setUp() public {
    _oracle = _deploy(0);
    vm.startPrank(_owner);
    _oracle.setAsset(makeAddr('a'), address(_feedA), false);
    _oracle.setAsset(makeAddr('b'), address(_feedB), false);
    vm.stopPrank();
    vm.warp(_oracle.gridTime(_MON));
  }

  function test_WhenTheHintsLengthIsWrong() external {
    vm.expectRevert(abi.encodeWithSelector(IRiskSampler.StarrRiskOracle_HintsLength.selector, 3, 1));
    _oracle.sample(new uint80[](1));
  }

  function test_WhenTheCursorHasNotStarted() external {
    // Wednesday noon, 3 days back is a Sunday, so the first day is Monday
    vm.warp(uint256(_MON + 2) * 1 days + 12 hours);
    assertEq(_deploy(3).nextDay(), _MON);
  }

  function test_WhenTheLastDayIsAFriday() external {
    vm.warp(_oracle.gridTime(_FRI));
    _rounds(1, 100e8, 100e8, block.timestamp - 60);
    _oracle.sample(_h(_id(1), _id(1)));
    assertEq(_oracle.lastDay(), _FRI);

    vm.warp(_oracle.gridTime(_FRI + 3) - 1);
    vm.expectRevert(IRiskSampler.StarrRiskOracle_NoDayReady.selector);
    _oracle.nextDay();
    vm.expectRevert(IRiskSampler.StarrRiskOracle_NoDayReady.selector);
    _oracle.sample(_h(0, 0));
    vm.warp(_oracle.gridTime(_FRI + 3));
    assertEq(_oracle.nextDay(), _FRI + 3);
  }

  function test_WhenAHintIsNewerThanTheGridTime() external {
    _put(_market, 1, 100e8, block.timestamp + 1);
    _expectInvalid(_market, _id(1));
    _oracle.sample(_h(_id(1), 0));
  }

  function test_WhenTheRoundAfterAHintIsNotLaterThanTheGridTime() external {
    _put(_market, 1, 100e8, block.timestamp - 100);
    _put(_market, 2, 100e8, block.timestamp);
    _expectInvalid(_market, _id(1));
    _oracle.sample(_h(_id(1), 0));
  }

  function test_WhenAHintIsOlderThanTheLastRound() external {
    _put(_market, 4, 100e8, block.timestamp - 70);
    _put(_market, 5, 100e8, block.timestamp - 60);
    _oracle.sample(_h(_id(5), 0));

    vm.warp(_oracle.gridTime(_MON + 1));
    // Round 5 is rewritten past the next grid time so that only the floor rule rejects round 4
    _put(_market, 5, 100e8, block.timestamp + 1);
    _expectInvalid(_market, _id(4));
    _oracle.sample(_h(_id(4), 0));
  }

  function test_WhenTheAnswerIsNotPositive() external {
    _put(_market, 1, -1, block.timestamp - 60);
    _expectInvalid(_market, _id(1));
    _oracle.sample(_h(_id(1), 0));
  }

  function test_WhenTheNextPhaseStartsAfterTheGridTime() external {
    _put(_market, 1, 100e8, block.timestamp - 60);
    _put(_feedA, 7, 100e8, block.timestamp - 100);
    _feedA.setRound(uint80(2 << 64 | 1), 100e8, block.timestamp + 50);
    _oracle.sample(_h(_id(1), _id(7)));
    assertEq(_oracle.assetState(address(_feedA)).lastRound, _id(7));
  }

  function test_WhenTheNextPhaseStartsAtOrBeforeTheGridTime() external {
    _put(_market, 1, 100e8, block.timestamp - 60);
    _put(_feedA, 7, 100e8, block.timestamp - 100);
    _feedA.setRound(uint80(2 << 64 | 1), 100e8, block.timestamp);
    _expectInvalid(_feedA, _id(7));
    _oracle.sample(_h(_id(1), _id(7)));
  }

  function test_WhenTheMarketHintRepeatsTheLastRound() external {
    _rounds(1, 100e8, 100e8, block.timestamp - 60);
    _oracle.sample(_h(_id(1), _id(1)));
    bytes32 _before = keccak256(abi.encode(_oracle.marketState(), _oracle.assetState(address(_feedA))));

    vm.warp(_oracle.gridTime(_MON + 1));
    vm.expectEmit(address(_oracle));
    emit IRiskSampler.DaySkipped(_MON + 1);
    _oracle.sample(_h(_id(1), _id(1)));

    assertEq(_oracle.lastDay(), _MON + 1);
    assertEq(keccak256(abi.encode(_oracle.marketState(), _oracle.assetState(address(_feedA)))), _before);
  }

  function test_WhenTheMarketHintIsZero() external {
    vm.expectEmit(address(_oracle));
    emit IRiskSampler.DaySkipped(_MON);
    _oracle.sample(_h(0, 0));
    assertEq(_oracle.lastDay(), _MON);
    assertEq(_oracle.marketState().lastRound, 0);
  }

  function test_WhenAnAssetHintIsZeroBeforeItsFirstRound() external {
    _rounds(1, 100e8, 100e8, block.timestamp - 60);
    _put(_feedB, 1, 100e8, block.timestamp + 1);
    _oracle.sample(_h(_id(1), _id(1)));
    assertEq(_oracle.assetState(address(_feedA)).lastRound, _id(1));
    assertEq(_oracle.assetState(address(_feedB)).lastRound, 0);
    assertEq(_oracle.assetState(address(_feedB)).lastPrice, 0);
  }

  function test_WhenAnAssetHintIsZeroAfterItsFirstRound() external {
    _rounds(1, 100e8, 100e8, block.timestamp - 60);
    _put(_feedB, 1, 100e8, block.timestamp);
    _expectInvalid(_feedB, 0);
    _oracle.sample(_h(_id(1), _id(1)));
  }

  function test_WhenAnAssetIsSampledForTheFirstTime() external {
    _rounds(1, 100e8, 100e8, block.timestamp - 60);
    vm.expectEmit(address(_oracle));
    emit IRiskSampler.Sampled(_MON);
    _oracle.sample(_h(_id(1), _id(1)));

    IRiskSampler.AssetState memory _a = _oracle.assetState(address(_feedA));
    assertEq(_a.lastRound, _id(1));
    assertEq(_a.lastPrice, 100e18);
    assertEq(_a.samples, 0);
    assertEq(_a.variance, 0);
    assertEq(_oracle.marketState().lastPrice, 100e18);
    assertEq(_oracle.marketState().samples, 0);
  }

  function test_WhenAReturnIsAtLeastPlusOneHalf() external {
    // 164.8722 is just above 100 * e^0.5
    _sampleTwice(100e8, 16_487_220_000);
    _assertAsset(0, 16_487_220_000e10);
  }

  function test_WhenAReturnIsAtMostMinusOneHalf() external {
    // 60.6530 is just below 100 * e^-0.5
    _sampleTwice(100e8, 6_065_300_000);
    _assertAsset(0, 6_065_300_000e10);
  }

  function test_WhenAReturnIsJustUnderOneHalf() external {
    // 164.7073 is just below 100 * e^0.499
    _sampleTwice(100e8, 16_470_730_000);
    _assertAsset(1, 16_470_730_000e10);
  }

  function test_WhenTheMarketReturnIsDropped() external {
    _sampleTwice(16_487_220_000, 100e8);
    assertEq(_oracle.marketState().samples, 0);
    assertEq(_oracle.marketState().lastPrice, 16_487_220_000e10);
    // The asset return itself is flat and valid, but has no market return to pair with
    _assertAsset(0, 100e18);
  }

  function _deploy(uint40 _seedDays) internal returns (StarrRiskOracle) {
    return
      new StarrRiskOracle(_owner, address(_market), IStarrRiskOracle.Params(0.97e18, 5 days, _seedDays, 4e18, 1e18));
  }

  function _sampleTwice(uint256 _marketPrice, uint256 _assetPrice) internal {
    _rounds(1, 100e8, 100e8, block.timestamp - 60);
    _oracle.sample(_h(_id(1), _id(1)));
    vm.warp(_oracle.gridTime(_MON + 1));
    _rounds(2, int256(_marketPrice), int256(_assetPrice), block.timestamp - 60);
    _oracle.sample(_h(_id(2), _id(2)));
  }

  function _assertAsset(uint32 _samples, uint128 _lastPrice) internal view {
    IRiskSampler.AssetState memory _a = _oracle.assetState(address(_feedA));
    assertEq(_a.samples, _samples);
    assertEq(_a.lastPrice, _lastPrice);
    assertEq(_a.lastRound, _id(2));
  }

  function _rounds(uint64 _k, int256 _marketAnswer, int256 _assetAnswer, uint256 _at) internal {
    _put(_market, _k, _marketAnswer, _at);
    _put(_feedA, _k, _assetAnswer, _at);
  }

  function _put(MockAggregator _feed, uint64 _k, int256 _answer, uint256 _at) internal {
    _feed.setRound(_id(_k), _answer, _at);
  }

  function _id(uint64 _k) internal pure returns (uint80) {
    return uint80((1 << 64) | _k);
  }

  /// @dev Hints for the market, asset a and asset b; b has no rounds, so its hint is 0
  function _h(uint80 _m, uint80 _a) internal pure returns (uint80[] memory _hints) {
    _hints = new uint80[](3);
    _hints[0] = _m;
    _hints[1] = _a;
  }

  function _expectInvalid(MockAggregator _feed, uint80 _hint) internal {
    vm.expectRevert(abi.encodeWithSelector(IRiskSampler.StarrRiskOracle_InvalidHint.selector, address(_feed), _hint));
  }
}
