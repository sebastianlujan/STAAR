// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {RiskMath} from "./libraries/RiskMath.sol";
import {IRiskOracle} from "./interfaces/IRiskOracle.sol";

/// @title RiskOracle
/// @notice Stores issuer fundamentals posted by trusted reporters and computes the Altman Z / EMS score on-chain,
///         so anyone can verify the score from the published ratios.
/// @dev Missing or stale reports return the maximum risk index. Fees go up to the maximum instead of swaps
///      reverting, so LPs are never underpaid for risk nobody is measuring.
contract RiskOracle is IRiskOracle {
    struct Report {
        RiskMath.Model model;
        uint64 updatedAt;
        int256 score;
        uint256 riskIndex;
        RiskMath.Fundamentals fundamentals;
    }

    address public owner;
    uint64 public maxAge;
    mapping(address reporter => bool) public isReporter;
    mapping(address asset => Report) internal _reports;

    event OwnerTransferred(address indexed newOwner);
    event ReporterSet(address indexed reporter, bool allowed);
    event MaxAgeSet(uint64 maxAge);
    event Reported(address indexed asset, RiskMath.Model model, int256 score, uint256 riskIndex);

    error NotOwner();
    error NotReporter();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address _owner, uint64 _maxAge) {
        owner = _owner;
        maxAge = _maxAge;
        emit OwnerTransferred(_owner);
        emit MaxAgeSet(_maxAge);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        owner = newOwner;
        emit OwnerTransferred(newOwner);
    }

    function setReporter(address reporter, bool allowed) external onlyOwner {
        isReporter[reporter] = allowed;
        emit ReporterSet(reporter, allowed);
    }

    function setMaxAge(uint64 _maxAge) external onlyOwner {
        maxAge = _maxAge;
        emit MaxAgeSet(_maxAge);
    }

    /// @notice Post the latest ratios for the issuer behind `asset`.
    /// @param model ALTMAN_Z for developed-market issuers, EMS for emerging-market issuers.
    function report(address asset, RiskMath.Model model, RiskMath.Fundamentals calldata f) external {
        if (!isReporter[msg.sender]) revert NotReporter();
        int256 s = RiskMath.score(model, f);
        uint256 r = RiskMath.riskIndex(model, s);
        _reports[asset] =
            Report({model: model, updatedAt: uint64(block.timestamp), score: s, riskIndex: r, fundamentals: f});
        emit Reported(asset, model, s, r);
    }

    /// @inheritdoc IRiskOracle
    function riskIndexOf(address asset) external view returns (uint256) {
        Report storage rep = _reports[asset];
        if (rep.updatedAt == 0 || block.timestamp - rep.updatedAt > maxAge) return RiskMath.RISK_MAX;
        return rep.riskIndex;
    }

    function getReport(address asset) external view returns (Report memory) {
        return _reports[asset];
    }

    function isFresh(address asset) external view returns (bool) {
        uint64 t = _reports[asset].updatedAt;
        return t != 0 && block.timestamp - t <= maxAge;
    }
}
