// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {FixedBasket} from 'contracts/FixedBasket.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {RoundHints} from 'test/utils/RoundHints.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockStockToken} from 'test/utils/mocks/MockStockToken.sol';

/// @dev Replays the path in test/fixtures/parity.json, written by sim/parity.py from the sim/risk.py reference model
contract UnitParity is Test {
  // 20_500 is a Monday
  uint40 internal constant _MON = 20_500;

  string internal _json;
  StarrRiskOracle internal _oracle;
  /// @dev The market feed first, then one feed per leg
  MockAggregator[] internal _feeds;
  address[] internal _tokens;
  FixedBasket internal _basket;

  function setUp() public {
    _json = vm.readFile(string.concat(vm.projectRoot(), '/test/fixtures/parity.json'));
    uint256[] memory _units = vm.parseJsonUintArray(_json, '.units');
    _feeds.push(new MockAggregator(8));
    // The deploy's _loadParams defaults, with seedDays 0 so the first sample is today
    _oracle = new StarrRiskOracle(
      makeAddr('owner'),
      address(_feeds[0]),
      IStarrRiskOracle.Params(vm.parseJsonUint(_json, '.lambda'), 432_000, 0, 4e18, 1.5e18)
    );
    vm.startPrank(makeAddr('owner'));
    for (uint256 _i; _i < _units.length; ++_i) {
      _feeds.push(new MockAggregator(8));
      _tokens.push(address(new MockStockToken()));
      _oracle.setAsset(_tokens[_i], address(_feeds[_i + 1]), false);
    }
    vm.stopPrank();
    _basket = new FixedBasket(_tokens, _units);
  }

  function test_WhenTheFixturePathIsSampled() external {
    _sampleAll();

    (uint256 _sigma, int256 _beta) = _oracle.basketSigma(address(_basket));
    assertApproxEqRel(_sigma, vm.parseJsonUint(_json, '.sigma'), 0.01e18);
    assertApproxEqRel(_beta, vm.parseJsonInt(_json, '.beta'), 0.01e18);

    int256[] memory _legBetas = vm.parseJsonIntArray(_json, '.legBetas');
    for (uint256 _i; _i < _tokens.length; ++_i) {
      (, int256 _legBeta,) = _oracle.moments(_tokens[_i]);
      assertApproxEqRel(_legBeta, _legBetas[_i], 0.01e18);
    }

    _oracle.poke(address(_basket));
    (uint8 _notch,) = _oracle.riskOf(address(_basket));
    assertEq(_notch, vm.parseJsonUint(_json, '.notch'));
  }

  /// @dev Samples one grid day per fixture price, setting each day's round a minute before its grid time
  function _sampleAll() internal {
    int256[][] memory _answers = new int256[][](_feeds.length);
    _answers[0] = vm.parseJsonIntArray(_json, '.market');
    for (uint256 _i = 1; _i < _feeds.length; ++_i) {
      _answers[_i] = vm.parseJsonIntArray(_json, string.concat('.answers[', vm.toString(_i - 1), ']'));
    }
    uint80[] memory _hints = new uint80[](_feeds.length);
    uint40 _d = _MON;
    for (uint256 _t; _t < _answers[0].length; ++_t) {
      // (d + 4) % 7 is 6 on Saturday and 0 on Sunday
      if ((_d + 4) % 7 == 6) _d += 2;
      else if ((_d + 4) % 7 == 0) _d += 1;
      vm.warp(_oracle.gridTime(_d++));
      for (uint256 _f; _f < _feeds.length; ++_f) {
        _feeds[_f].setRound(uint80((1 << 64) | (_t + 1)), _answers[_f][_t], block.timestamp - 60);
        _hints[_f] = RoundHints.find(_feeds[_f], block.timestamp, _hints[_f]);
      }
      _oracle.sample(_hints);
    }
  }
}
