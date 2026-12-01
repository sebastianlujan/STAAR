// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrAccess} from 'interfaces/IStarrAccess.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';

contract UnitRegistry is Test {
  address internal _owner = makeAddr('owner');
  address internal _token = makeAddr('token');
  address internal _otherToken = makeAddr('otherToken');
  MockAggregator internal _marketFeed = new MockAggregator(8);
  MockAggregator internal _feed = new MockAggregator(8);
  MockAggregator internal _otherFeed = new MockAggregator(6);
  SampledOracle internal _oracle;

  function setUp() public {
    _oracle = new SampledOracle(_owner, address(_marketFeed), IStarrRiskOracle.Params(0.97e18, 5 days, 150, 4e18, 1e18));
  }

  function test_WhenTheCallerIsNotTheOwner() external {
    vm.expectRevert(IStarrAccess.StarrRiskOracle_OnlyOwner.selector);
    _oracle.setAsset(_token, address(_feed), false);
  }

  function test_WhenTheOracleIsLocked() external {
    vm.startPrank(_owner);
    _oracle.lock();
    vm.expectRevert(IStarrAccess.StarrRiskOracle_Locked.selector);
    _oracle.setAsset(_token, address(_feed), false);
  }

  function test_WhenTheTokenIsZero() external {
    vm.prank(_owner);
    vm.expectRevert(IStarrAccess.StarrRiskOracle_ZeroAddress.selector);
    _oracle.setAsset(address(0), address(_feed), false);
  }

  function test_WhenTheFeedIsZero() external {
    vm.prank(_owner);
    vm.expectRevert(IStarrAccess.StarrRiskOracle_ZeroAddress.selector);
    _oracle.setAsset(_token, address(0), false);
  }

  function test_WhenTheFeedIsTheMarketFeed() external {
    vm.prank(_owner);
    vm.expectRevert(abi.encodeWithSelector(IRiskSampler.StarrRiskOracle_FeedInUse.selector, address(_marketFeed)));
    _oracle.setAsset(_token, address(_marketFeed), false);
  }

  function test_WhenTheFeedServesAnotherToken() external {
    vm.startPrank(_owner);
    _oracle.setAsset(_token, address(_feed), false);
    vm.expectRevert(abi.encodeWithSelector(IRiskSampler.StarrRiskOracle_FeedInUse.selector, address(_feed)));
    _oracle.setAsset(_otherToken, address(_feed), false);
  }

  function test_WhenTheFeedChangesAfterASample() external {
    vm.prank(_owner);
    _oracle.setAsset(_token, address(_feed), false);
    _oracle.markSampled(address(_feed));

    vm.prank(_owner);
    vm.expectRevert(abi.encodeWithSelector(IRiskSampler.StarrRiskOracle_FeedLocked.selector, _token));
    _oracle.setAsset(_token, address(_otherFeed), false);
  }

  function test_WhenDdExemptFlipsAfterASample() external {
    vm.prank(_owner);
    _oracle.setAsset(_token, address(_feed), false);
    _oracle.markSampled(address(_feed));

    vm.expectEmit(address(_oracle));
    emit IRiskSampler.AssetSet(_token, address(_feed), true);
    vm.prank(_owner);
    _oracle.setAsset(_token, address(_feed), true);

    assertEq(_oracle.assets().length, 1);
    assertEq(_oracle.feedOf(_token), address(_feed));
  }

  function test_WhenANewAssetIsSet() external {
    vm.expectEmit(address(_oracle));
    emit IRiskSampler.AssetSet(_token, address(_otherFeed), false);
    vm.prank(_owner);
    _oracle.setAsset(_token, address(_otherFeed), false);

    assertEq(_oracle.feedOf(_token), address(_otherFeed));
    assertEq(_oracle.assets()[0], _token);
    // 6-decimal feed: scale 1e12
    assertEq(_oracle.scaleOf(_token), 1e12);
  }

  function test_WhenTheFeedChangesBeforeASample() external {
    vm.startPrank(_owner);
    _oracle.setAsset(_token, address(_feed), false);
    _oracle.setAsset(_token, address(_otherFeed), false);
    _oracle.setAsset(_otherToken, address(_feed), false);
    vm.stopPrank();

    assertEq(_oracle.assets().length, 2);
    assertEq(_oracle.feedOf(_token), address(_otherFeed));
    assertEq(_oracle.feedOf(_otherToken), address(_feed));
  }

  function test_WhenANon_ownerCallsLock() external {
    vm.expectRevert(IStarrAccess.StarrRiskOracle_OnlyOwner.selector);
    _oracle.lock();
  }

  function test_WhenLockIsCalledTwice() external {
    vm.startPrank(_owner);
    _oracle.lock();
    vm.expectRevert(IStarrAccess.StarrRiskOracle_Locked.selector);
    _oracle.lock();
  }

  function test_WhenTheOwnerCallsLock() external {
    assertFalse(_oracle.locked());
    vm.expectEmit(address(_oracle));
    emit IStarrAccess.Locked();
    vm.prank(_owner);
    _oracle.lock();
    assertTrue(_oracle.locked());
  }

  function test_WhenTheConstructorGetsAZeroOwnerOrMarketFeed() external {
    vm.expectRevert(IStarrAccess.StarrRiskOracle_ZeroAddress.selector);
    new StarrRiskOracle(address(0), address(_marketFeed), IStarrRiskOracle.Params(0.97e18, 5 days, 150, 4e18, 1e18));
    vm.expectRevert(IStarrAccess.StarrRiskOracle_ZeroAddress.selector);
    new StarrRiskOracle(_owner, address(0), IStarrRiskOracle.Params(0.97e18, 5 days, 150, 4e18, 1e18));
  }

  function test_WhenLambdaIsNotBetweenZeroAndOne() external {
    vm.expectRevert(IRiskSampler.StarrRiskOracle_InvalidParams.selector);
    new StarrRiskOracle(_owner, address(_marketFeed), IStarrRiskOracle.Params(1e18, 5 days, 150, 4e18, 1e18));
    vm.expectRevert(IRiskSampler.StarrRiskOracle_InvalidParams.selector);
    new StarrRiskOracle(_owner, address(_marketFeed), IStarrRiskOracle.Params(0, 5 days, 150, 4e18, 1e18));
  }
}

/// @dev Marks a feed as sampled; sampling itself is not implemented yet
contract SampledOracle is StarrRiskOracle {
  constructor(
    address _owner,
    address _marketFeed,
    IStarrRiskOracle.Params memory _params
  ) StarrRiskOracle(_owner, _marketFeed, _params) {}

  function markSampled(address _feed) external {
    _states[_feed].lastRound = 1;
  }

  function scaleOf(address _token) external view returns (uint64) {
    return _configs[_token].scale;
  }
}
