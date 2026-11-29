// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {RiskMath} from "./libraries/RiskMath.sol";
import {IRiskOracle} from "./interfaces/IRiskOracle.sol";

/// @title TJARRegistry
/// @notice Registry of TJARs: baskets of tokenized stocks whose Uniswap v4 pools share one risk-scored
///         "fee ETF" schedule. Each TJAR has:
///         - target weights across its tokenized stocks
///         - an Adjusted Risk Rent (ARR) curve: LP fee = f(weighted issuer risk)
///         - a manager seat, sold at auction for a fixed term, that can rebalance weights and tune the fee
///           within bounds the risk model sets
contract TJARRegistry {
    using PoolIdLibrary for PoolKey;

    uint16 public constant BPS = 10_000;

    struct TJAR {
        address[] assets;
        uint16[] weightsBps;
        uint24 minFee; // LP fee (pips) when the basket risk is 0
        uint24 maxFee; // LP fee (pips) when the basket risk is 1e18
        uint24 maxAdjust; // how far (pips) the manager can move the fee off the ARR curve
        int24 feeAdjust; // manager's current adjustment
        uint16 managementFeeBps; // hook fee on swap output, paid to the active manager
        uint16 maxShiftBps; // max change of any single weight per rebalance
        uint32 rebalanceCooldown;
        uint64 lastRebalance;
        address manager;
        uint64 managerUntil;
    }

    struct TJARParams {
        address[] assets;
        uint16[] weightsBps;
        uint24 minFee;
        uint24 maxFee;
        uint24 maxAdjust;
        uint16 managementFeeBps;
        uint16 maxShiftBps;
        uint32 rebalanceCooldown;
    }

    /// @dev Management fee is capped at 1% of swap output.
    uint16 public constant MAX_MANAGEMENT_FEE_BPS = 100;

    address public owner;
    address public auction;
    address public hook;
    IRiskOracle public oracle;

    TJAR[] internal _tjars;
    /// @dev Stores id + 1 so that 0 means "not attached".
    mapping(PoolId => uint256) internal _poolTjar;

    event OwnerTransferred(address indexed newOwner);
    event AuctionSet(address indexed auction);
    event HookSet(address indexed hook);
    event OracleSet(address indexed oracle);
    event TJARCreated(uint256 indexed id, address[] assets, uint16[] weightsBps);
    event PoolAttached(uint256 indexed id, PoolId indexed poolId);
    event ManagerSet(uint256 indexed id, address indexed manager, uint64 until);
    event Rebalanced(uint256 indexed id, uint16[] weightsBps);
    event FeeAdjusted(uint256 indexed id, int24 feeAdjust);

    error NotOwner();
    error NotAuction();
    error NotManager();
    error InvalidParams();
    error InvalidWeights();
    error ShiftTooLarge();
    error CooldownActive();
    error AdjustTooLarge();
    error UnknownTJAR();
    error PoolAlreadyAttached();
    error InvalidPool();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyActiveManager(uint256 id) {
        if (msg.sender != activeManager(id)) revert NotManager();
        _;
    }

    constructor(address _owner, IRiskOracle _oracle) {
        owner = _owner;
        oracle = _oracle;
        emit OwnerTransferred(_owner);
        emit OracleSet(address(_oracle));
    }

    // ---------------------------------------------------------------------------------------------
    // Admin
    // ---------------------------------------------------------------------------------------------

    function transferOwnership(address newOwner) external onlyOwner {
        owner = newOwner;
        emit OwnerTransferred(newOwner);
    }

    function setAuction(address _auction) external onlyOwner {
        auction = _auction;
        emit AuctionSet(_auction);
    }

    function setHook(address _hook) external onlyOwner {
        hook = _hook;
        emit HookSet(_hook);
    }

    function setOracle(IRiskOracle _oracle) external onlyOwner {
        oracle = _oracle;
        emit OracleSet(address(_oracle));
    }

    function createTJAR(TJARParams calldata p) external onlyOwner returns (uint256 id) {
        if (
            p.assets.length == 0 || p.minFee > p.maxFee || p.maxFee > LPFeeLibrary.MAX_LP_FEE
                || p.maxAdjust > LPFeeLibrary.MAX_LP_FEE || p.managementFeeBps > MAX_MANAGEMENT_FEE_BPS
                || p.maxShiftBps > BPS
        ) revert InvalidParams();
        _checkWeights(p.assets.length, p.weightsBps);
        for (uint256 i; i < p.assets.length; ++i) {
            if (p.assets[i] == address(0)) revert InvalidParams();
            for (uint256 j; j < i; ++j) {
                if (p.assets[i] == p.assets[j]) revert InvalidParams();
            }
        }

        id = _tjars.length;
        TJAR storage t = _tjars.push();
        t.assets = p.assets;
        t.weightsBps = p.weightsBps;
        t.minFee = p.minFee;
        t.maxFee = p.maxFee;
        t.maxAdjust = p.maxAdjust;
        t.managementFeeBps = p.managementFeeBps;
        t.maxShiftBps = p.maxShiftBps;
        t.rebalanceCooldown = p.rebalanceCooldown;
        emit TJARCreated(id, p.assets, p.weightsBps);
    }

    /// @notice Route a (not yet initialized) dynamic-fee pool through the STARR hook under TJAR `id`.
    /// @dev One side of the pair must be one of the TJAR's tokenized stocks.
    function attachPool(PoolKey calldata key, uint256 id) external onlyOwner {
        if (id >= _tjars.length) revert UnknownTJAR();
        if (address(key.hooks) != hook || !LPFeeLibrary.isDynamicFee(key.fee)) revert InvalidPool();
        if (!_holds(_tjars[id], key.currency0) && !_holds(_tjars[id], key.currency1)) revert InvalidPool();
        PoolId poolId = key.toId();
        if (_poolTjar[poolId] != 0) revert PoolAlreadyAttached();
        _poolTjar[poolId] = id + 1;
        emit PoolAttached(id, poolId);
    }

    // ---------------------------------------------------------------------------------------------
    // Auction
    // ---------------------------------------------------------------------------------------------

    function setManager(uint256 id, address manager, uint64 until) external {
        if (msg.sender != auction) revert NotAuction();
        if (id >= _tjars.length) revert UnknownTJAR();
        TJAR storage t = _tjars[id];
        t.manager = manager;
        t.managerUntil = until;
        t.feeAdjust = 0;
        emit ManagerSet(id, manager, until);
    }

    // ---------------------------------------------------------------------------------------------
    // Manager
    // ---------------------------------------------------------------------------------------------

    /// @notice Move the TJAR's target weights. Each weight may move at most `maxShiftBps` per call.
    function rebalance(uint256 id, uint16[] calldata newWeights) external onlyActiveManager(id) {
        TJAR storage t = _tjars[id];
        if (block.timestamp < uint256(t.lastRebalance) + t.rebalanceCooldown) revert CooldownActive();
        _checkWeights(t.assets.length, newWeights);
        for (uint256 i; i < newWeights.length; ++i) {
            uint16 a = t.weightsBps[i];
            uint16 b = newWeights[i];
            if ((a > b ? a - b : b - a) > t.maxShiftBps) revert ShiftTooLarge();
        }
        t.weightsBps = newWeights;
        t.lastRebalance = uint64(block.timestamp);
        emit Rebalanced(id, newWeights);
    }

    /// @notice Tune the LP fee off the ARR curve by at most ±maxAdjust pips (result is clamped to [minFee, maxFee]).
    function setFeeAdjust(uint256 id, int24 adjust) external onlyActiveManager(id) {
        TJAR storage t = _tjars[id];
        int256 a = adjust < 0 ? -int256(adjust) : int256(adjust);
        if (a > int256(uint256(t.maxAdjust))) revert AdjustTooLarge();
        t.feeAdjust = adjust;
        emit FeeAdjusted(id, adjust);
    }

    // ---------------------------------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------------------------------

    function count() external view returns (uint256) {
        return _tjars.length;
    }

    function getTJAR(uint256 id) external view returns (TJAR memory) {
        if (id >= _tjars.length) revert UnknownTJAR();
        return _tjars[id];
    }

    function activeManager(uint256 id) public view returns (address) {
        if (id >= _tjars.length) revert UnknownTJAR();
        TJAR storage t = _tjars[id];
        return block.timestamp < t.managerUntil ? t.manager : address(0);
    }

    /// @notice Weighted risk index of the basket, in [0, 1e18].
    function riskOf(uint256 id) public view returns (uint256 risk) {
        if (id >= _tjars.length) revert UnknownTJAR();
        TJAR storage t = _tjars[id];
        for (uint256 i; i < t.assets.length; ++i) {
            risk += oracle.riskIndexOf(t.assets[i]) * t.weightsBps[i];
        }
        risk /= BPS;
    }

    /// @notice Current LP fee: ARR curve at the basket's risk, plus the active manager's adjustment.
    function lpFeeOf(uint256 id) public view returns (uint24) {
        TJAR storage t = _tjars[id];
        int256 fee = int256(uint256(RiskMath.arrFee(riskOf(id), t.minFee, t.maxFee)));
        if (activeManager(id) != address(0)) fee += t.feeAdjust;
        if (fee < int256(uint256(t.minFee))) fee = int256(uint256(t.minFee));
        if (fee > int256(uint256(t.maxFee))) fee = int256(uint256(t.maxFee));
        return uint24(uint256(fee));
    }

    function tjarOfPool(PoolId poolId) public view returns (bool attached, uint256 id) {
        uint256 v = _poolTjar[poolId];
        return v == 0 ? (false, 0) : (true, v - 1);
    }

    /// @notice Everything the hook needs for a swap in one call.
    function swapTerms(PoolId poolId)
        external
        view
        returns (bool attached, uint256 id, uint24 lpFee, address manager, uint16 managementFeeBps)
    {
        (attached, id) = tjarOfPool(poolId);
        if (!attached) return (false, 0, 0, address(0), 0);
        lpFee = lpFeeOf(id);
        manager = activeManager(id);
        managementFeeBps = manager == address(0) ? 0 : _tjars[id].managementFeeBps;
    }

    // ---------------------------------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------------------------------

    function _checkWeights(uint256 n, uint16[] calldata w) internal pure {
        if (w.length != n) revert InvalidWeights();
        uint256 sum;
        for (uint256 i; i < n; ++i) {
            sum += w[i];
        }
        if (sum != BPS) revert InvalidWeights();
    }

    function _holds(TJAR storage t, Currency c) internal view returns (bool) {
        address a = Currency.unwrap(c);
        for (uint256 i; i < t.assets.length; ++i) {
            if (t.assets[i] == a) return true;
        }
        return false;
    }
}
