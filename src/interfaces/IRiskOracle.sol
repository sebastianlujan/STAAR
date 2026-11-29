// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface IRiskOracle {
    /// @notice Normalized risk of the issuer behind `asset`: 0 = safe, 1e18 = distress (or no fresh data).
    function riskIndexOf(address asset) external view returns (uint256);
}
