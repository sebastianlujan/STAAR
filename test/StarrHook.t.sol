// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {MockERC20} from "solmate/src/test/utils/mocks/MockERC20.sol";

import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";

import {RiskMath} from "../src/libraries/RiskMath.sol";
import {RiskOracle} from "../src/RiskOracle.sol";
import {IRiskOracle} from "../src/interfaces/IRiskOracle.sol";
import {TJARRegistry} from "../src/TJARRegistry.sol";
import {ManagementAuction} from "../src/ManagementAuction.sol";
import {IERC20Minimal} from "../src/interfaces/IERC20Minimal.sol";
import {StarrHook} from "../src/StarrHook.sol";

contract StarrHookTest is Test {
    using PoolIdLibrary for PoolKey;
    using CurrencyLibrary for Currency;

    uint160 constant SQRT_PRICE_1_1 = 79228162514264337593543950336;
    uint24 constant MIN_FEE = 500; // 0.05%
    uint24 constant MAX_FEE = 10_000; // 1.00%
    uint16 constant MGMT_BPS = 10; // 0.10%
    uint64 constant AUCTION = 1 days;
    uint64 constant TERM = 30 days;

    address admin = makeAddr("admin");
    address reporter = makeAddr("reporter");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address lpVault = makeAddr("lpVault");

    IPoolManager manager;
    PoolSwapTest swapRouter;
    PoolModifyLiquidityTest lpRouter;

    MockERC20 usdc;
    MockERC20 xAAPL; // healthy issuer
    MockERC20 xRISK; // distressed issuer

    RiskOracle oracle;
    TJARRegistry registry;
    ManagementAuction auction;
    StarrHook hook;

    uint256 tjarId;
    PoolKey aaplKey;
    PoolKey riskKey;

    RiskMath.Fundamentals SAFE = RiskMath.Fundamentals(0.2e18, 0.5e18, 0.3e18, 2e18, 1e18); // Z = 4.13
    RiskMath.Fundamentals DISTRESS = RiskMath.Fundamentals(-0.1e18, -0.5e18, -0.1e18, 0.2e18, 0.5e18); // Z = -0.53

    function setUp() public {
        manager = new PoolManager(address(this));
        swapRouter = new PoolSwapTest(manager);
        lpRouter = new PoolModifyLiquidityTest(manager);

        usdc = _token("USDC");
        xAAPL = _token("xAAPL");
        xRISK = _token("xRISK");

        vm.startPrank(admin);
        oracle = new RiskOracle(admin, 7 days);
        oracle.setReporter(reporter, true);
        registry = new TJARRegistry(admin, IRiskOracle(address(oracle)));
        auction = new ManagementAuction(
            admin, registry, IERC20Minimal(address(usdc)), AUCTION, TERM, 10 minutes, 500 /* +5% */
        );
        registry.setAuction(address(auction));
        vm.stopPrank();

        address hookAddr = address(
            uint160(
                Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
                    | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG
            ) | (uint160(0x5741) << 144)
        );
        deployCodeTo("StarrHook.sol:StarrHook", abi.encode(manager, registry), hookAddr);
        hook = StarrHook(hookAddr);

        vm.startPrank(admin);
        registry.setHook(address(hook));

        address[] memory assets = new address[](2);
        assets[0] = address(xAAPL);
        assets[1] = address(xRISK);
        uint16[] memory weights = new uint16[](2);
        weights[0] = 5_000;
        weights[1] = 5_000;
        tjarId = registry.createTJAR(
            TJARRegistry.TJARParams({
                assets: assets,
                weightsBps: weights,
                minFee: MIN_FEE,
                maxFee: MAX_FEE,
                maxAdjust: 1_000,
                managementFeeBps: MGMT_BPS,
                maxShiftBps: 1_000,
                rebalanceCooldown: 1 days
            })
        );
        auction.setMarket(tjarId, 100e18, lpVault);

        aaplKey = _key(xAAPL, usdc);
        riskKey = _key(xRISK, usdc);
        registry.attachPool(aaplKey, tjarId);
        registry.attachPool(riskKey, tjarId);
        vm.stopPrank();

        vm.startPrank(reporter);
        oracle.report(address(xAAPL), RiskMath.Model.ALTMAN_Z, SAFE);
        oracle.report(address(xRISK), RiskMath.Model.ALTMAN_Z, DISTRESS);
        vm.stopPrank();

        _fund(alice);
        _fund(bob);

        manager.initialize(aaplKey, SQRT_PRICE_1_1);
        manager.initialize(riskKey, SQRT_PRICE_1_1);
        lpRouter.modifyLiquidity(aaplKey, ModifyLiquidityParams(-6000, 6000, 1000e18, 0), "");
        lpRouter.modifyLiquidity(riskKey, ModifyLiquidityParams(-6000, 6000, 1000e18, 0), "");
    }

    // ---------------------------------------------------------------------------------------------
    // Risk-scored fees (ARR)
    // ---------------------------------------------------------------------------------------------

    function test_basketRisk_isWeightedAverage() public view {
        assertEq(registry.riskOf(tjarId), 0.5e18);
        assertEq(registry.lpFeeOf(tjarId), 5_250);
    }

    function test_swap_appliesArrFee() public {
        vm.expectEmit(true, true, false, true, address(hook));
        emit StarrHook.ArrApplied(aaplKey.toId(), tjarId, 5_250);
        _swap(aaplKey, 1e18);
    }

    function test_feeRisesWhenIssuerDeteriorates() public {
        vm.prank(reporter);
        oracle.report(address(xAAPL), RiskMath.Model.ALTMAN_Z, DISTRESS);
        assertEq(registry.lpFeeOf(tjarId), MAX_FEE);

        vm.expectEmit(true, true, false, true, address(hook));
        emit StarrHook.ArrApplied(aaplKey.toId(), tjarId, MAX_FEE);
        _swap(aaplKey, 1e18);
    }

    function test_staleReport_chargesMaxFee() public {
        vm.prank(reporter);
        oracle.report(address(xRISK), RiskMath.Model.ALTMAN_Z, SAFE);
        assertEq(registry.lpFeeOf(tjarId), MIN_FEE);

        vm.warp(block.timestamp + 8 days);
        assertEq(registry.lpFeeOf(tjarId), MAX_FEE);
    }

    function test_emsModel_mixesWithZ() public {
        // EMS 5.10 -> grey-zone midpoint -> risk 0.5
        vm.prank(reporter);
        oracle.report(address(xRISK), RiskMath.Model.EMS, RiskMath.Fundamentals(0.1e18, 0.1e18, 0.05e18, 0.5e18, 0));
        // EMS = 3.25 + 0.656 + 0.326 + 0.336 + 0.525 = 5.093 -> risk ≈ 0.5047; AAPL risk 0
        uint256 risk = registry.riskOf(tjarId);
        assertApproxEqAbs(risk, 0.2523e18, 0.0001e18);
    }

    function test_unregisteredPool_cannotInitialize() public {
        MockERC20 other = _token("OTHER");
        PoolKey memory k = _key(other, usdc);
        vm.expectRevert();
        manager.initialize(k, SQRT_PRICE_1_1);
    }

    function test_attachPool_rejectsStaticFee() public {
        PoolKey memory k = aaplKey;
        k.fee = 3000;
        vm.prank(admin);
        vm.expectRevert(TJARRegistry.InvalidPool.selector);
        registry.attachPool(k, tjarId);
    }

    // ---------------------------------------------------------------------------------------------
    // Management auction
    // ---------------------------------------------------------------------------------------------

    function test_auction_fullCycle() public {
        auction.start(tjarId);

        vm.prank(alice);
        auction.bid(tjarId, 100e18);

        vm.prank(bob);
        vm.expectRevert(ManagementAuction.BidTooLow.selector);
        auction.bid(tjarId, 104e18);

        vm.prank(bob);
        auction.bid(tjarId, 105e18);
        assertEq(auction.refunds(alice), 100e18);

        vm.warp(block.timestamp + AUCTION);
        auction.settle(tjarId);

        assertEq(registry.activeManager(tjarId), bob);
        assertEq(usdc.balanceOf(lpVault), 105e18);

        uint256 before = usdc.balanceOf(alice);
        vm.prank(alice);
        auction.withdrawRefund();
        assertEq(usdc.balanceOf(alice) - before, 100e18);

        // No new auction while the term is running; allowed after it ends.
        vm.expectRevert(ManagementAuction.TermActive.selector);
        auction.start(tjarId);
        vm.warp(block.timestamp + TERM);
        assertEq(registry.activeManager(tjarId), address(0));
        auction.start(tjarId);
    }

    function test_auction_lateBidExtends() public {
        auction.start(tjarId);
        (uint64 endsAt,,,) = auction.auctions(tjarId);
        vm.warp(endsAt - 1);
        vm.prank(alice);
        auction.bid(tjarId, 100e18);
        (uint64 newEnd,,,) = auction.auctions(tjarId);
        assertEq(newEnd, endsAt - 1 + 10 minutes);
    }

    // ---------------------------------------------------------------------------------------------
    // Active management
    // ---------------------------------------------------------------------------------------------

    function test_manager_earnsManagementFee() public {
        _installManager(alice);

        _swap(aaplKey, 1e18);

        // exact-in zeroForOne: the fee is taken in the output currency (currency1)
        Currency out = aaplKey.currency1;
        uint256 owed = hook.accrued(alice, out.toId());
        assertGt(owed, 0);

        vm.prank(alice);
        hook.claim(out);
        assertEq(manager.balanceOf(alice, out.toId()), owed);
        assertEq(hook.accrued(alice, out.toId()), 0);
    }

    function test_noManager_noManagementFee() public {
        _swap(aaplKey, 1e18);
        assertEq(hook.accrued(address(0), aaplKey.currency0.toId()), 0);
        assertEq(hook.accrued(address(0), aaplKey.currency1.toId()), 0);
    }

    function test_manager_tunesFeeWithinBand() public {
        _installManager(alice);
        vm.startPrank(alice);
        registry.setFeeAdjust(tjarId, -1_000);
        assertEq(registry.lpFeeOf(tjarId), 4_250);
        vm.expectRevert(TJARRegistry.AdjustTooLarge.selector);
        registry.setFeeAdjust(tjarId, 1_001);
        vm.stopPrank();

        // adjustment lapses with the term
        vm.warp(block.timestamp + TERM);
        assertEq(registry.lpFeeOf(tjarId), 5_250);
    }

    function test_manager_rebalanceBounded() public {
        _installManager(alice);
        uint16[] memory w = new uint16[](2);

        w[0] = 6_000;
        w[1] = 4_000;
        vm.prank(alice);
        registry.rebalance(tjarId, w);
        assertEq(registry.riskOf(tjarId), 0.4e18); // tilted toward the healthy issuer

        vm.prank(alice);
        vm.expectRevert(TJARRegistry.CooldownActive.selector);
        registry.rebalance(tjarId, w);

        vm.warp(block.timestamp + 1 days);
        w[0] = 8_000;
        w[1] = 2_000;
        vm.prank(alice);
        vm.expectRevert(TJARRegistry.ShiftTooLarge.selector);
        registry.rebalance(tjarId, w);

        vm.prank(bob);
        vm.expectRevert(TJARRegistry.NotManager.selector);
        registry.rebalance(tjarId, w);
    }

    // ---------------------------------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------------------------------

    function _token(string memory sym) internal returns (MockERC20 t) {
        t = new MockERC20(sym, sym, 18);
        t.mint(address(this), 1e30);
        t.approve(address(swapRouter), type(uint256).max);
        t.approve(address(lpRouter), type(uint256).max);
    }

    function _key(MockERC20 a, MockERC20 b) internal view returns (PoolKey memory) {
        (address t0, address t1) = address(a) < address(b) ? (address(a), address(b)) : (address(b), address(a));
        return PoolKey({
            currency0: Currency.wrap(t0),
            currency1: Currency.wrap(t1),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
    }

    function _swap(PoolKey memory key, uint256 amountIn) internal returns (uint256 amountOut) {
        BalanceDelta d = swapRouter.swap(
            key,
            SwapParams({
                zeroForOne: true,
                amountSpecified: -int256(amountIn),
                sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
            }),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            ""
        );
        amountOut = uint256(uint128(d.amount1()));
    }

    function _fund(address who) internal {
        usdc.mint(who, 1_000e18);
        vm.prank(who);
        usdc.approve(address(auction), type(uint256).max);
    }

    function _installManager(address who) internal {
        auction.start(tjarId);
        vm.prank(who);
        auction.bid(tjarId, 100e18);
        vm.warp(block.timestamp + AUCTION);
        auction.settle(tjarId);
    }
}
