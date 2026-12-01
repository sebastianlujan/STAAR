// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskGrader} from 'interfaces/IRiskGrader.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';

contract UnitHysteresis is Test {
  uint40 internal constant _HYSTERESIS = 5 days;

  HysteresisOracle internal _oracle;
  address internal _basket = makeAddr('basket');

  function setUp() public {
    _oracle = new HysteresisOracle(
      makeAddr('owner'), address(new MockAggregator(8)), IStarrRiskOracle.Params(0.97e18, _HYSTERESIS, 0, 4e18, 1e18)
    );
  }

  function test_WhenABetterNotchWaitsLessThanTheHysteresis() external {
    _oracle.store(_basket, 5, false);
    _oracle.store(_basket, 2, false);
    skip(_HYSTERESIS - 1);
    assertEq(_oracle.store(_basket, 2, false), 5);
    assertEq(_oracle.risk(_basket).notchPlusOne, 6);
    assertEq(_oracle.risk(_basket).pendingNotch, 2);
  }

  function test_WhenABetterNotchWaitsTheFullHysteresis() external {
    _oracle.store(_basket, 5, false);
    _oracle.store(_basket, 2, false);
    skip(_HYSTERESIS);
    assertEq(_oracle.store(_basket, 2, false), 2);
    IRiskGrader.Risk memory _risk = _oracle.risk(_basket);
    assertEq(_risk.notchPlusOne, 3);
    assertEq(_risk.pendingSince, 0);
  }

  function test_WhenAWorseOrEqualNotchArrivesDuringAPendingUpgrade() external {
    _oracle.store(_basket, 5, false);
    _oracle.store(_basket, 2, false);
    skip(1 days);
    assertEq(_oracle.store(_basket, 7, false), 7);
    assertEq(_oracle.risk(_basket).pendingSince, 0);

    // The same holds for an equal notch
    _oracle.store(_basket, 3, false);
    assertGt(_oracle.risk(_basket).pendingSince, 0);
    assertEq(_oracle.store(_basket, 7, false), 7);
    assertEq(_oracle.risk(_basket).pendingSince, 0);
  }

  function test_WhenTwoBetterNotchesArrive() external {
    _oracle.store(_basket, 8, false);
    _oracle.store(_basket, 2, false);
    skip(1 days);
    _oracle.store(_basket, 5, false);
    assertEq(_oracle.risk(_basket).pendingNotch, 5);
    // A better candidate than the pending one never lowers it
    _oracle.store(_basket, 3, false);
    assertEq(_oracle.risk(_basket).pendingNotch, 5);
    skip(_HYSTERESIS);
    assertEq(_oracle.store(_basket, 3, false), 5);
  }
}

/// @dev Exposes the hysteresis step and the stored risk so notches can be fed directly
contract HysteresisOracle is StarrRiskOracle {
  constructor(
    address _owner,
    address _marketFeed,
    IStarrRiskOracle.Params memory _params
  ) StarrRiskOracle(_owner, _marketFeed, _params) {}

  function store(address _basket, uint8 _target, bool _frozen) external returns (uint8) {
    return _store(_basket, _target, _frozen);
  }

  function risk(address _basket) external view returns (Risk memory) {
    return _risks[_basket];
  }
}
