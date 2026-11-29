// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {RiskMath} from "../src/libraries/RiskMath.sol";

contract RiskMathHarness {
    function score(RiskMath.Model m, RiskMath.Fundamentals memory f) external pure returns (int256) {
        return RiskMath.score(m, f);
    }
}

contract RiskMathTest is Test {
    RiskMathHarness h = new RiskMathHarness();

    function _f(int256 x1, int256 x2, int256 x3, int256 x4, int256 x5)
        internal
        pure
        returns (RiskMath.Fundamentals memory)
    {
        return RiskMath.Fundamentals(x1, x2, x3, x4, x5);
    }

    function test_altmanZ_matchesFormula() public pure {
        // 1.2*0.2 + 1.4*0.5 + 3.3*0.3 + 0.6*2 + 1.0*1 = 4.13
        assertEq(RiskMath.altmanZ(_f(0.2e18, 0.5e18, 0.3e18, 2e18, 1e18)), 4.13e18);
    }

    function test_ems_matchesFormula() public pure {
        // 3.25 + 6.56*0.1 + 3.26*0.1 + 6.72*0.05 + 1.05*0.5 = 5.093 (X5 ignored)
        assertEq(RiskMath.ems(_f(0.1e18, 0.1e18, 0.05e18, 0.5e18, 99e18)), 5.093e18);
    }

    function test_riskIndex_zones() public pure {
        assertEq(RiskMath.riskIndex(RiskMath.Model.ALTMAN_Z, 3e18), 0);
        assertEq(RiskMath.riskIndex(RiskMath.Model.ALTMAN_Z, 1.81e18), 1e18);
        assertEq(RiskMath.riskIndex(RiskMath.Model.ALTMAN_Z, -5e18), 1e18);
        assertEq(RiskMath.riskIndex(RiskMath.Model.ALTMAN_Z, 2.40e18), 0.5e18); // grey-zone midpoint
        assertEq(RiskMath.riskIndex(RiskMath.Model.EMS, 5.85e18), 0);
        assertEq(RiskMath.riskIndex(RiskMath.Model.EMS, 5.10e18), 0.5e18);
        assertEq(RiskMath.riskIndex(RiskMath.Model.EMS, 4.35e18), 1e18);
    }

    function test_arrFee_endpoints() public pure {
        assertEq(RiskMath.arrFee(0, 500, 10_000), 500);
        assertEq(RiskMath.arrFee(1e18, 500, 10_000), 10_000);
        assertEq(RiskMath.arrFee(0.5e18, 500, 10_000), 5_250);
        assertEq(RiskMath.arrFee(5e18, 500, 10_000), 10_000); // clamped
    }

    function test_score_rejectsAbsurdRatios() public {
        vm.expectRevert(RiskMath.RatioOutOfBounds.selector);
        h.score(RiskMath.Model.ALTMAN_Z, _f(1001e18, 0, 0, 0, 0));
    }

    /// Higher score never means higher risk.
    function testFuzz_riskIndex_monotonic(int256 a, int256 b, bool ems) public pure {
        a = bound(a, -100e18, 100e18);
        b = bound(b, -100e18, 100e18);
        if (a > b) (a, b) = (b, a);
        RiskMath.Model m = ems ? RiskMath.Model.EMS : RiskMath.Model.ALTMAN_Z;
        assertGe(RiskMath.riskIndex(m, a), RiskMath.riskIndex(m, b));
        assertLe(RiskMath.riskIndex(m, a), 1e18);
    }

    function testFuzz_arrFee_inRange(uint256 risk, uint24 minFee, uint24 maxFee) public pure {
        minFee = uint24(bound(minFee, 0, 1_000_000));
        maxFee = uint24(bound(maxFee, minFee, 1_000_000));
        uint24 fee = RiskMath.arrFee(risk, minFee, maxFee);
        assertGe(fee, minFee);
        assertLe(fee, maxFee);
    }
}
