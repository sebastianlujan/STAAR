// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {FactorPathSim} from 'test/utils/FactorPathSim.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';

contract UnitMoments is Test {
  // 20_500 is a Monday
  uint40 internal constant _MON = 20_500;
  // ln(1.05), the size of every return in the constant-size paths, and its square
  int256 internal constant _C = 0.048790164169432e18;
  uint256 internal constant _C2 = 0.00238048011968e18;
  bytes32 internal constant _SEED = keccak256('starr');

  address internal _owner = makeAddr('owner');
  address internal _token = makeAddr('token');
  MockAggregator internal _market = new MockAggregator(8);
  MockAggregator internal _feedA = new MockAggregator(8);
  MomentsOracle internal _oracle;

  function setUp() public {
    _oracle = new MomentsOracle(_owner, address(_market), IStarrRiskOracle.Params(0.97e18, 5 days, 0, 4e18, 1e18));
    vm.prank(_owner);
    _oracle.setAsset(_token, address(_feedA), false);
  }

  function test_WhenAFactorPathHasAKnownBeta() external {
    _simulate(_SEED, 250);
    (, int256 _beta,) = _oracle.moments(_token);
    assertApproxEqAbs(_beta, 1.2e18, 0.15e18);
  }

  function test_WhenAFactorPathHasAKnownVolatility() external {
    _simulate(_SEED, 250);
    (uint256 _variance,,) = _oracle.moments(_token);
    // True daily variance 1.2^2 * 0.01^2 + 0.004^2 = 1.6e-4, annualized with 252 days
    uint256 _truth = FixedPointMathLib.sqrtWad(252 * 1.6e14);
    assertApproxEqRel(FixedPointMathLib.sqrtWad(252 * _variance), _truth, 0.15e18);
  }

  function test_WhenTheMomentsAreReplayedIndependently() external {
    (int256[] memory _rm, int256[] memory _ra) = _simulate(_SEED, 120);
    int256 _lambda = 0.97e18;
    int256 _vm;
    int256 _va;
    int256 _cov;
    int256 _decay = 1e18;
    for (uint256 _t; _t < _rm.length; ++_t) {
      _vm = (_lambda * _vm + (1e18 - _lambda) * (_rm[_t] * _rm[_t] / 1e18)) / 1e18;
      _va = (_lambda * _va + (1e18 - _lambda) * (_ra[_t] * _ra[_t] / 1e18)) / 1e18;
      _cov = (_lambda * _cov + (1e18 - _lambda) * (_ra[_t] * _rm[_t] / 1e18)) / 1e18;
      _decay = _decay * _lambda / 1e18;
    }
    // Every return is valid, so both series hold the same 120 updates
    int256 _weight = 1e18 - _decay;
    _vm = _vm * 1e18 / _weight;
    _va = _va * 1e18 / _weight;
    _cov = _cov * 1e18 / _weight;
    int256 _beta = _cov * 1e18 / _vm;
    int256 _idio = _va - (_beta * _beta / 1e18) * _vm / 1e18;

    (uint256 _variance, int256 _got, uint256 _gotIdio) = _oracle.moments(_token);
    assertApproxEqRel(_oracle.marketVariance(), uint256(_vm), 1e12);
    assertApproxEqRel(_variance, uint256(_va), 1e12);
    assertApproxEqRel(_got, _beta, 1e12);
    // The idiosyncratic part is a small difference of two close numbers, so its tolerance is wider
    assertApproxEqRel(_gotIdio, uint256(_idio), 1e13);
  }

  function test_WhenTheVarianceIsBelowBetaSquaredTimesTheMarketVariance() external view {
    // beta = 1e14 / 5e13 = 2, so beta^2 * varM = 2e14 is above the variance 1e14
    (int256 _beta, uint256 _idio) = _oracle.split(1e14, 1e14, 5e13);
    assertEq(_beta, 2e18);
    assertEq(_idio, 0);
  }

  function test_WhenTheMarketVarianceIsZero() external {
    // The market never moves while the asset swings by the same size each day
    uint256[2] memory _answers = [uint256(100e8), 105e8];
    for (uint256 _t; _t < 6; ++_t) {
      _day(_t, 100e8, int256(_answers[_t % 2]));
    }
    (uint256 _variance, int256 _beta, uint256 _idio) = _oracle.moments(_token);
    assertEq(_oracle.marketVariance(), 0);
    assertApproxEqRel(_variance, _C2, 1e9);
    assertEq(_beta, 0);
    assertEq(_idio, _variance);
    (_beta, _idio) = _oracle.split(5e15, 0, 0);
    assertEq(_beta, 0);
    assertEq(_idio, 5e15);
  }

  /// forge-config: default.fuzz.runs = 100
  function test_WhenTheReturnsHaveAConstantSize(uint8 _n) external {
    uint256 _count = bound(_n, 1, 30);
    // Both feeds move together by +-ln(1.05), so beta is exactly 1 and nothing is idiosyncratic
    for (uint256 _t; _t <= _count; ++_t) {
      _day(_t, _t % 2 == 0 ? int256(100e8) : int256(105e8), _t % 2 == 0 ? int256(100e8) : int256(105e8));
    }
    // 1 - lambda^n by repeated multiplication, independent of expWad
    uint256 _decay = 1e18;
    for (uint256 _k; _k < _count; ++_k) {
      _decay = _decay * 0.97e18 / 1e18;
    }
    uint256 _weight = 1e18 - _decay;

    // The stored moment is the raw EWMA, which sums to c^2 * (1 - lambda^n)
    assertApproxEqRel(_oracle.assetState(address(_feedA)).variance, _C2 * _weight / 1e18, 1e9);
    assertApproxEqRel(_oracle.marketState().variance, _C2 * _weight / 1e18, 1e9);
    // The corrected moment is c^2 again, whatever n is
    (uint256 _variance, int256 _beta, uint256 _idio) = _oracle.moments(_token);
    assertApproxEqRel(_variance, _C2, 1e9);
    assertApproxEqRel(_oracle.marketVariance(), _C2, 1e9);
    assertApproxEqRel(_beta, 1e18, 1e9);
    assertEq(_idio, 0);
  }

  function test_WhenNoReturnWasCounted() external {
    _day(0, 100e8, 100e8);
    (uint256 _variance, int256 _beta, uint256 _idio) = _oracle.moments(_token);
    assertEq(_variance, 0);
    assertEq(_beta, 0);
    assertEq(_idio, 0);
    assertEq(_oracle.marketVariance(), 0);
  }

  function test_WhenAnAssetDoubles() external {
    _day(0, 100e8, 100e8);
    _day(1, 105e8, 200e8);
    (uint256 _variance,,) = _oracle.moments(_token);
    assertApproxEqRel(_variance, 0.4804530139182014e18, 1e9);
    assertGt(_oracle.assetState(address(_feedA)).covariance, 0);
    assertApproxEqRel(_oracle.marketVariance(), _C2, 1e9);
  }

  function test_WhenTheMarketFallsFortyPercent() external {
    _day(0, 100e8, 100e8);
    _day(1, 60e8, 60e8);
    assertApproxEqRel(_oracle.marketVariance(), 0.2609428178959135e18, 1e9);
    (uint256 _variance, int256 _beta,) = _oracle.moments(_token);
    assertEq(_variance, _oracle.marketVariance());
    assertApproxEqAbs(_beta, 1e18, 100);
    _day(2, 60e8, 60e8);
    assertEq(_oracle.marketState().samples, 2);
    assertGt(_oracle.marketVariance(), 0.12e18);
    assertGt(_oracle.assetState(address(_feedA)).covariance, 0);
  }

  /// forge-config: default.fuzz.runs = 200
  function test_WhenARandomPathIsSampled(bytes32 _seed, uint8 _days, int256 _beta, uint256 _sigma) external {
    // Large sigmas push some returns past 0.5
    (int256[] memory _rm, int256[] memory _ra) = FactorPathSim.returnsOf(
      _seed, bound(_days, 2, 12), bound(_beta, -2e18, 2e18), int256(bound(_sigma, 1e15, 0.1e18)), 0.004e18
    );
    _feed(FactorPathSim.pricesOf(1e14, _rm), FactorPathSim.pricesOf(1e14, _ra));

    (uint256 _variance,, uint256 _idio) = _oracle.moments(_token);
    assertLe(_idio, _variance);
  }

  function _simulate(bytes32 _seed, uint256 _days) internal returns (int256[] memory _rm, int256[] memory _ra) {
    (_rm, _ra) = FactorPathSim.returnsOf(_seed, _days, 1.2e18, 0.01e18, 0.004e18);
    _feed(FactorPathSim.pricesOf(100e8, _rm), FactorPathSim.pricesOf(100e8, _ra));
  }

  function _feed(int256[] memory _pm, int256[] memory _pa) internal {
    for (uint256 _t; _t < _pm.length; ++_t) {
      _day(_t, _pm[_t], _pa[_t]);
    }
  }

  /// @dev Samples the `_t`-th grid day, skipping weekends, with the given e8 answers
  function _day(uint256 _t, int256 _marketAnswer, int256 _assetAnswer) internal {
    uint40 _d = _oracle.lastDay() == 0 ? _MON : _oracle.lastDay() + 1;
    // (d + 4) % 7 is 6 on Saturday and 0 on Sunday
    if ((_d + 4) % 7 == 6) _d += 2;
    else if ((_d + 4) % 7 == 0) _d += 1;
    vm.warp(_oracle.gridTime(_d));
    uint80 _id = uint80((1 << 64) | (_t + 1));
    _market.setRound(_id, _marketAnswer, block.timestamp - 60);
    _feedA.setRound(_id, _assetAnswer, block.timestamp - 60);
    uint80[] memory _hints = new uint80[](2);
    _hints[0] = _id;
    _hints[1] = _id;
    _oracle.sample(_hints);
  }
}

/// @dev Exposes the internal split so its floor can be hit with chosen inputs
contract MomentsOracle is StarrRiskOracle {
  constructor(
    address _owner,
    address _marketFeed,
    IStarrRiskOracle.Params memory _params
  ) StarrRiskOracle(_owner, _marketFeed, _params) {}

  function split(uint256 _v, int256 _c, uint256 _m) external pure returns (int256, uint256) {
    return _split(_v, _c, _m);
  }
}
