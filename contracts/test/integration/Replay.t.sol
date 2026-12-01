// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Test.sol';

import {IntegrationBase} from 'test/integration/IntegrationBase.t.sol';

/// @notice Replays the real feed history day by day and logs the basket's grade after each sampled day
contract IntegrationReplay is IntegrationBase {
  uint256 internal _now;
  bool internal _first;

  /// @dev After the first sample, each day is sampled and poked just after its own grid time
  function _beforeSample(uint40 _day) internal override {
    if (_first) _first = false;
    else vm.warp(_oracle.gridTime(_day) + 1 hours);
  }

  function test_Replay() external {
    _now = block.timestamp;
    _first = true;
    uint256 _leftEleven;
    uint256[12] memory _daysByNotch;
    uint256 _days;
    uint256 _minSigma = type(uint256).max;
    uint256 _maxSigma;
    uint8 _notch;
    uint24 _fee;

    while (true) {
      vm.warp(_now);
      (bool _sampled, uint40 _day) = _sampleNextDay();
      if (!_sampled) break;
      ++_days;
      _oracle.poke(address(_basket));
      bool _frozen;
      (_notch, _frozen) = _oracle.riskOf(address(_basket));
      (uint256 _sigma, int256 _beta) = _oracle.basketSigma(address(_basket));
      _fee = _hook.feeByNotch(_notch);
      assertLt(_notch, 12);
      ++_daysByNotch[_notch];
      if (_leftEleven == 0 && _notch != 11 && _daysByNotch[11] != 0) _leftEleven = _day;
      _minSigma = _sigma < _minSigma ? _sigma : _minSigma;
      _maxSigma = _sigma > _maxSigma ? _sigma : _maxSigma;
      console.log(
        string.concat(
          'day ',
          vm.toString(_day),
          ' sigmaBps ',
          vm.toString(_sigma / 1e14),
          ' beta ',
          vm.toString(_beta),
          ' notch ',
          vm.toString(_notch),
          ' feePips ',
          vm.toString(_fee),
          _frozen ? ' frozen' : ' live'
        )
      );
    }

    assertGe(_days, 100, 'sampled days');
    assertEq(_fee, _hook.feeByNotch(_notch));
    console.log('days', _days);
    for (uint256 _n; _n < 12; ++_n) {
      if (_daysByNotch[_n] != 0) console.log(string.concat('notch ', vm.toString(_n), ' days'), _daysByNotch[_n]);
    }
    console.log('sigma bps min / max', _minSigma / 1e14, _maxSigma / 1e14);
    console.log('first day applied notch left 11 after being 11 (0 = never)', _leftEleven);
    console.log('final notch / fee pips', _notch, _fee);
  }
}
