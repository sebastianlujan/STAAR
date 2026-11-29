// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TJARRegistry} from "./TJARRegistry.sol";

/// @title StarrHook — Stack on ARRs
/// @notice Uniswap v4 hook for pools of tokenized stocks grouped into TJARs.
///         - beforeInitialize: only dynamic-fee pools registered to a TJAR may use this hook.
///         - beforeSwap: overrides the LP fee with the TJAR's Adjusted Risk Rent (risk-scored fee + manager tweak).
///         - afterSwap: charges the management fee on the swap's unspecified side and credits it to the
///           TJAR's active manager as ERC-6909 claims on the PoolManager.
contract StarrHook is IHooks {
    using PoolIdLibrary for PoolKey;
    using CurrencyLibrary for Currency;

    IPoolManager public immutable poolManager;
    TJARRegistry public immutable registry;

    /// @notice Management fees owed to each manager, per currency (ERC-6909 id = uint160(currency)).
    mapping(address manager => mapping(uint256 currencyId => uint256)) public accrued;

    /// @dev Transient slots carrying the manager terms from beforeSwap to afterSwap.
    bytes32 private constant MANAGER_SLOT = keccak256("starr.swap.manager");
    bytes32 private constant MGMT_BPS_SLOT = keccak256("starr.swap.mgmtBps");

    event ArrApplied(PoolId indexed poolId, uint256 indexed tjarId, uint24 lpFee);
    event ManagementFeeAccrued(address indexed manager, Currency indexed currency, uint256 amount);
    event Claimed(address indexed manager, Currency indexed currency, uint256 amount);

    error NotPoolManager();
    error PoolNotRegistered();
    error HookNotImplemented();

    modifier onlyPoolManager() {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        _;
    }

    constructor(IPoolManager _poolManager, TJARRegistry _registry) {
        poolManager = _poolManager;
        registry = _registry;
        Hooks.validateHookPermissions(IHooks(address(this)), getHookPermissions());
    }

    function getHookPermissions() public pure returns (Hooks.Permissions memory) {
        return Hooks.Permissions({
            beforeInitialize: true,
            afterInitialize: false,
            beforeAddLiquidity: false,
            afterAddLiquidity: false,
            beforeRemoveLiquidity: false,
            afterRemoveLiquidity: false,
            beforeSwap: true,
            afterSwap: true,
            beforeDonate: false,
            afterDonate: false,
            beforeSwapReturnDelta: false,
            afterSwapReturnDelta: true,
            afterAddLiquidityReturnDelta: false,
            afterRemoveLiquidityReturnDelta: false
        });
    }

    // ---------------------------------------------------------------------------------------------
    // Hook callbacks
    // ---------------------------------------------------------------------------------------------

    function beforeInitialize(address, PoolKey calldata key, uint160) external view onlyPoolManager returns (bytes4) {
        if (!LPFeeLibrary.isDynamicFee(key.fee)) revert PoolNotRegistered();
        (bool attached,) = registry.tjarOfPool(key.toId());
        if (!attached) revert PoolNotRegistered();
        return IHooks.beforeInitialize.selector;
    }

    function beforeSwap(address, PoolKey calldata key, SwapParams calldata, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        PoolId poolId = key.toId();
        (bool attached, uint256 id, uint24 lpFee, address manager, uint16 mgmtBps) = registry.swapTerms(poolId);
        if (!attached) revert PoolNotRegistered();

        bytes32 mSlot = MANAGER_SLOT;
        bytes32 bSlot = MGMT_BPS_SLOT;
        assembly ("memory-safe") {
            tstore(mSlot, manager)
            tstore(bSlot, mgmtBps)
        }

        emit ArrApplied(poolId, id, lpFee);
        return (IHooks.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, lpFee | LPFeeLibrary.OVERRIDE_FEE_FLAG);
    }

    function afterSwap(address, PoolKey calldata key, SwapParams calldata params, BalanceDelta delta, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, int128)
    {
        address manager;
        uint256 mgmtBps;
        bytes32 mSlot = MANAGER_SLOT;
        bytes32 bSlot = MGMT_BPS_SLOT;
        assembly ("memory-safe") {
            manager := tload(mSlot)
            mgmtBps := tload(bSlot)
            tstore(mSlot, 0)
            tstore(bSlot, 0)
        }
        if (manager == address(0) || mgmtBps == 0) return (IHooks.afterSwap.selector, 0);

        // The fee is taken in the unspecified currency (output for exact-in, input for exact-out).
        bool specifiedIs0 = (params.amountSpecified < 0) == params.zeroForOne;
        (Currency feeCurrency, int128 amount) =
            specifiedIs0 ? (key.currency1, delta.amount1()) : (key.currency0, delta.amount0());
        if (amount < 0) amount = -amount;

        uint256 fee = (uint256(uint128(amount)) * mgmtBps) / 10_000;
        if (fee == 0) return (IHooks.afterSwap.selector, 0);

        uint256 currencyId = feeCurrency.toId();
        poolManager.mint(address(this), currencyId, fee);
        accrued[manager][currencyId] += fee;
        emit ManagementFeeAccrued(manager, feeCurrency, fee);

        // fee <= |amount| <= type(int128).max, so the cast is safe.
        return (IHooks.afterSwap.selector, int128(int256(fee)));
    }

    // ---------------------------------------------------------------------------------------------
    // Manager payouts
    // ---------------------------------------------------------------------------------------------

    /// @notice Transfer accrued management fees to the caller as ERC-6909 claims on the PoolManager.
    ///         Claims can be redeemed for the underlying token via PoolManager.burn + take.
    function claim(Currency currency) external returns (uint256 amount) {
        uint256 currencyId = currency.toId();
        amount = accrued[msg.sender][currencyId];
        if (amount == 0) return 0;
        accrued[msg.sender][currencyId] = 0;
        poolManager.transfer(msg.sender, currencyId, amount);
        emit Claimed(msg.sender, currency, amount);
    }

    // ---------------------------------------------------------------------------------------------
    // Unused callbacks (not enabled in the address flags)
    // ---------------------------------------------------------------------------------------------

    function afterInitialize(address, PoolKey calldata, uint160, int24) external pure returns (bytes4) {
        revert HookNotImplemented();
    }

    function beforeAddLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterAddLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeRemoveLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterRemoveLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }
}
