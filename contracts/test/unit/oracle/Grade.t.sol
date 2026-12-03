// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {FixedBasket} from 'contracts/FixedBasket.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {Test} from 'forge-std/Test.sol';
import {IRiskGrader} from 'interfaces/IRiskGrader.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {FactorPathSim} from 'test/utils/FactorPathSim.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockStockToken} from 'test/utils/mocks/MockStockToken.sol';

contract UnitGrade is Test {
  // 20_500 is a Monday
  uint40 internal constant _MON = 20_500;
  bytes32 internal constant _SEED = keccak256('starr');

  address internal _owner = makeAddr('owner');
  address internal _tokenA = address(new MockStockToken());
  address internal _tokenB = address(new MockStockToken());
  MockAggregator internal _market = new MockAggregator(8);
  MockAggregator internal _feedA = new MockAggregator(8);
  MockAggregator internal _feedB = new MockAggregator(8);
  GradeOracle internal _oracle;
  FixedBasket internal _single;

  function setUp() public {
    _oracle = new GradeOracle(_owner, address(_market), IStarrRiskOracle.Params(0.97e18, 5 days, 0, 4e18, 1e18));
    vm.startPrank(_owner);
    _oracle.setAsset(_tokenA, address(_feedA), false);
    _oracle.setAsset(_tokenB, address(_feedB), false);
    vm.stopPrank();
    _single = new FixedBasket(_array(_tokenA), _units(1));
  }

  function test_WhenSigmaIsAtABandEdge() external view {
    assertEq(_oracle.notchOf(0, 0), 1);
    assertEq(_oracle.notchOf(0.12e18 - 1, 0), 1);
    assertEq(_oracle.notchOf(0.12e18, 0), 4);
    assertEq(_oracle.notchOf(0.2e18 - 1, 0), 4);
    assertEq(_oracle.notchOf(0.2e18, 0), 7);
    assertEq(_oracle.notchOf(0.3e18 - 1, 0), 7);
    assertEq(_oracle.notchOf(0.3e18, 0), 10);
  }

  function test_WhenABasketHasOneLeg() external {
    _simulate(250);
    (uint256 _sigma, int256 _beta) = _oracle.basketSigma(address(_single));
    (uint256 _variance, int256 _legBeta,) = _oracle.moments(_tokenA);
    // sigma^2 = 252 * (beta^2 * varM + idio) = 252 * var for a single leg
    assertApproxEqRel(_sigma, FixedPointMathLib.sqrtWad(252 * _variance), 1e9);
    assertEq(_beta, _legBeta);
    // True annual volatility is sqrt(252 * (1.2^2 * 0.006^2 + 0.008^2)) = 17.3%
    assertGt(_sigma, 0.12e18);
    assertLt(_sigma, 0.2e18);
  }

  function test_WhenABasketIsDiversified() external {
    _simulate(250);
    FixedBasket _pair = new FixedBasket(_array2(_tokenA, _tokenB), _units2(1, 1));
    (uint256 _alone,) = _oracle.basketSigma(address(_single));
    (uint256 _both, int256 _beta) = _oracle.basketSigma(address(_pair));
    // Leg B has the same beta and the opposite idiosyncratic noise, so the basket keeps mostly the market part
    assertLt(_both * 10, _alone * 9);
    assertApproxEqAbs(_beta, 1.2e18, 0.15e18);
  }

  function test_WhenTheAdjustmentIsOutOfRange() external view {
    assertEq(_oracle.notchOf(0.5e18, 5), 11);
    assertEq(_oracle.notchOf(0.01e18, -5), 0);
    assertEq(_oracle.notchOf(0.12e18, 5), 5);
    assertEq(_oracle.notchOf(0.12e18, -5), 3);
    assertEq(_oracle.notchOf(0.5e18, 1), 11);
    assertEq(_oracle.notchOf(0.01e18, -1), 0);
    assertEq(_oracle.notchOf(0.5e18, 0), 10);
  }

  function test_WhenALegHasAShortHistory() external {
    _simulate(29);
    assertEq(_oracle.adjustment(_array(_tokenA)), 1);
    (uint256 _sigma,) = _oracle.basketSigma(address(_single));
    _oracle.poke(address(_single));
    (uint8 _notch,) = _oracle.riskOf(address(_single));
    assertEq(_notch, _oracle.notchOf(_sigma, 0) + 1);
  }

  function test_WhenALegHasThirtySamples() external {
    _simulate(30);
    assertEq(_oracle.assetState(address(_feedA)).samples, 30);
    assertEq(_oracle.adjustment(_array(_tokenA)), 0);
  }

  function test_WhenSriGetsAClassInRange() external view {
    // Rows are CRM 1..6, columns MRM 1..7 (PRIIPs pt 52)
    uint8[7][6] memory _matrix = [
      [1, 2, 3, 4, 5, 6, 7],
      [1, 2, 3, 4, 5, 6, 7],
      [3, 3, 3, 4, 5, 6, 7],
      [5, 5, 5, 5, 5, 6, 7],
      [5, 5, 5, 5, 5, 6, 7],
      [6, 6, 6, 6, 6, 6, 7]
    ];
    for (uint8 _crm = 1; _crm <= 6; ++_crm) {
      for (uint8 _mrm = 1; _mrm <= 7; ++_mrm) {
        assertEq(_oracle.sri(_mrm, _crm), _matrix[_crm - 1][_mrm - 1]);
      }
    }
  }

  function test_WhenSriGetsAClassOutOfRange() external {
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidClass.selector);
    _oracle.sri(0, 1);
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidClass.selector);
    _oracle.sri(8, 1);
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidClass.selector);
    _oracle.sri(1, 0);
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidClass.selector);
    _oracle.sri(1, 7);
  }

  function test_WhenTheIssuerCreditClassIsRead() external view {
    assertEq(_oracle.ISSUER_CRM(), 4);
  }

  function test_WhenTheBasketLegsAreEmpty() external {
    FixedBasket _empty = new FixedBasket(new address[](0), new uint256[](0));
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidBasket.selector);
    _oracle.basketSigma(address(_empty));
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidBasket.selector);
    _oracle.poke(address(_empty));
  }

  function test_WhenTheBasketLegsDifferInLength() external {
    FixedBasket _bad = new FixedBasket(_array2(_tokenA, _tokenB), _units(1));
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidBasket.selector);
    _oracle.basketSigma(address(_bad));
    vm.expectRevert(IRiskGrader.StarrRiskOracle_InvalidBasket.selector);
    _oracle.poke(address(_bad));
  }

  function test_WhenALegIsNotRegistered() external {
    address _ghost = makeAddr('ghost');
    FixedBasket _bad = new FixedBasket(_array(_ghost), _units(1));
    vm.expectRevert(abi.encodeWithSelector(IRiskGrader.StarrRiskOracle_UnknownAsset.selector, _ghost));
    _oracle.basketSigma(address(_bad));
  }

  function test_WhenABasketWasNeverPoked() external view {
    (uint8 _notch, bool _frozen) = _oracle.riskOf(address(_single));
    assertEq(_notch, 11);
    assertTrue(_frozen);
  }

  function test_WhenABasketIsPoked() external {
    _simulate(250);
    (uint256 _sigma,) = _oracle.basketSigma(address(_single));
    vm.expectEmit(address(_oracle));
    emit IRiskGrader.Poked(address(_single), 4, false, _sigma);
    _oracle.poke(address(_single));
    (uint8 _notch, bool _frozen) = _oracle.riskOf(address(_single));
    // 17.3% is band B (base 4) and the history is long enough for no adjustment
    assertEq(_notch, 4);
    assertFalse(_frozen);
  }

  function test_WhenAnAssetLosesFortyPercentItsGradeWorsensAndPersists() external {
    _day(0, 100e8, 100e8, 100e8);
    _day(1, 100e8, 100e8, 100e8);
    _oracle.poke(address(_single));
    (uint8 _before, bool _frozenBefore) = _oracle.riskOf(address(_single));
    assertFalse(_frozenBefore);
    _day(2, 100e8, 60e8, 100e8);
    _oracle.poke(address(_single));
    (uint8 _after, bool _frozenAfter) = _oracle.riskOf(address(_single));
    assertFalse(_frozenAfter);
    assertGt(_after, _before);
    _day(3, 100e8, 60e8, 100e8);
    _oracle.poke(address(_single));
    (uint8 _next,) = _oracle.riskOf(address(_single));
    assertEq(_next, _after);
  }

  function test_WhenRiskOfIsCalled() external {
    _simulate(250);
    _oracle.poke(address(_single));
    // A cold slot, as on the first read of a swap
    vm.cool(address(_oracle));
    uint256 _gas = gasleft();
    _oracle.riskOf(address(_single));
    assertLt(_gas - gasleft(), 5000);
  }

  /// @dev Samples `_days` more grid days; leg A follows beta 1.2 plus noise, leg B the same beta with the opposite noise
  function _simulate(uint256 _days) internal {
    (int256[] memory _rm, int256[] memory _ra) = FactorPathSim.returnsOf(_SEED, _days, 1.2e18, 0.006e18, 0.008e18);
    int256[] memory _rb = new int256[](_days);
    for (uint256 _t; _t < _days; ++_t) {
      // 2 * 1.2 * rm - ra = 1.2 * rm - noise
      _rb[_t] = FixedPointMathLib.sMulWad(2.4e18, _rm[_t]) - _ra[_t];
    }
    int256[] memory _pm = FactorPathSim.pricesOf(100e8, _rm);
    int256[] memory _pa = FactorPathSim.pricesOf(100e8, _ra);
    int256[] memory _pb = FactorPathSim.pricesOf(100e8, _rb);
    for (uint256 _t; _t < _pm.length; ++_t) {
      _day(_t, _pm[_t], _pa[_t], _pb[_t]);
    }
  }

  function _day(uint256 _t, int256 _marketAnswer, int256 _answerA, int256 _answerB) internal {
    uint40 _d = _oracle.lastDay() == 0 ? _MON : _oracle.lastDay() + 1;
    // (d + 4) % 7 is 6 on Saturday and 0 on Sunday
    if ((_d + 4) % 7 == 6) _d += 2;
    else if ((_d + 4) % 7 == 0) _d += 1;
    vm.warp(_oracle.gridTime(_d));
    uint80 _id = uint80((1 << 64) | (_t + 1));
    _market.setRound(_id, _marketAnswer, block.timestamp - 60);
    _feedA.setRound(_id, _answerA, block.timestamp - 60);
    _feedB.setRound(_id, _answerB, block.timestamp - 60);
    uint80[] memory _hints = new uint80[](3);
    _hints[0] = _id;
    _hints[1] = _id;
    _hints[2] = _id;
    _oracle.sample(_hints);
  }

  function _array(address _a) internal pure returns (address[] memory _out) {
    _out = new address[](1);
    _out[0] = _a;
  }

  function _array2(address _a, address _b) internal pure returns (address[] memory _out) {
    _out = new address[](2);
    _out[0] = _a;
    _out[1] = _b;
  }

  function _units(uint256 _u) internal pure returns (uint256[] memory _out) {
    _out = new uint256[](1);
    _out[0] = _u;
  }

  function _units2(uint256 _u, uint256 _v) internal pure returns (uint256[] memory _out) {
    _out = new uint256[](2);
    _out[0] = _u;
    _out[1] = _v;
  }
}

/// @dev Exposes the internal grading steps so edges and clamps can be hit with chosen inputs
contract GradeOracle is StarrRiskOracle {
  constructor(
    address _owner,
    address _marketFeed,
    IStarrRiskOracle.Params memory _params
  ) StarrRiskOracle(_owner, _marketFeed, _params) {}

  function notchOf(uint256 _sigma, int256 _adjust) external pure returns (uint8) {
    return _notchOf(_sigma, _adjust);
  }

  function adjustment(address[] memory _tokens) external view returns (int256) {
    return _adjustment(_tokens);
  }
}
