// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title RiskMath
/// @notice Credit-risk scoring for tokenized-stock issuers and the Adjusted Risk Rent (ARR) curve.
/// @dev All ratios and scores are WAD-scaled (1e18 = 1.0).
///
///      Altman Z-score (public manufacturers, 1968):
///          Z = 1.2·X1 + 1.4·X2 + 3.3·X3 + 0.6·X4 + 1.0·X5
///          safe > 2.99, grey 1.81–2.99, distress < 1.81
///
///      Emerging Market Score (Altman, Hartzell & Peck, 1995), i.e. Z'' + 3.25:
///          EMS = 3.25 + 6.56·X1 + 3.26·X2 + 6.72·X3 + 1.05·X4
///          safe > 5.85, grey 4.35–5.85, distress < 4.35
///
///      X1 = working capital / total assets
///      X2 = retained earnings / total assets
///      X3 = EBIT / total assets
///      X4 = market value of equity / total liabilities (Z) — book value of equity / total liabilities (EMS)
///      X5 = sales / total assets (Z only; ignored by EMS)
library RiskMath {
    int256 internal constant WAD = 1e18;
    uint256 internal constant RISK_MAX = 1e18;

    /// @dev Ratios outside ±1000 are treated as bad data.
    int256 internal constant MAX_ABS_RATIO = 1000e18;

    enum Model {
        ALTMAN_Z,
        EMS
    }

    struct Fundamentals {
        int256 x1;
        int256 x2;
        int256 x3;
        int256 x4;
        int256 x5;
    }

    error RatioOutOfBounds();

    function altmanZ(Fundamentals memory f) internal pure returns (int256) {
        return (12 * f.x1 + 14 * f.x2 + 33 * f.x3 + 6 * f.x4 + 10 * f.x5) / 10;
    }

    function ems(Fundamentals memory f) internal pure returns (int256) {
        return 325e16 + (656 * f.x1 + 326 * f.x2 + 672 * f.x3 + 105 * f.x4) / 100;
    }

    /// @return distress score at or below which risk is maximal
    /// @return safe score at or above which risk is zero
    function thresholds(Model model) internal pure returns (int256 distress, int256 safe) {
        if (model == Model.ALTMAN_Z) return (181e16, 299e16);
        return (435e16, 585e16);
    }

    function validate(Fundamentals memory f) internal pure {
        if (
            _abs(f.x1) > MAX_ABS_RATIO || _abs(f.x2) > MAX_ABS_RATIO || _abs(f.x3) > MAX_ABS_RATIO
                || _abs(f.x4) > MAX_ABS_RATIO || _abs(f.x5) > MAX_ABS_RATIO
        ) revert RatioOutOfBounds();
    }

    function score(Model model, Fundamentals memory f) internal pure returns (int256) {
        validate(f);
        return model == Model.ALTMAN_Z ? altmanZ(f) : ems(f);
    }

    /// @notice Maps a raw score to a normalized risk index in [0, 1e18].
    /// @dev 0 = safe zone, 1e18 = distress zone, linear across the grey zone.
    ///      Normalizing lets baskets mix issuers scored with different models.
    function riskIndex(Model model, int256 s) internal pure returns (uint256) {
        (int256 distress, int256 safe) = thresholds(model);
        if (s >= safe) return 0;
        if (s <= distress) return RISK_MAX;
        return uint256(((safe - s) * WAD) / (safe - distress));
    }

    /// @notice Adjusted Risk Rent: the LP fee (in pips, 1e6 = 100%) a pool charges for a given risk.
    function arrFee(uint256 risk, uint24 minFee, uint24 maxFee) internal pure returns (uint24) {
        if (risk > RISK_MAX) risk = RISK_MAX;
        return uint24(uint256(minFee) + (uint256(maxFee - minFee) * risk) / RISK_MAX);
    }

    function _abs(int256 x) private pure returns (int256) {
        return x < 0 ? -x : x;
    }
}
