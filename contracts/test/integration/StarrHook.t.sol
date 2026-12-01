// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Test.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {CustomRevert} from '@uniswap/v4-core/src/libraries/CustomRevert.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolModifyLiquidityTest} from '@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol';
import {PoolSwapTest} from '@uniswap/v4-core/src/test/PoolSwapTest.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IntegrationBase} from 'test/integration/IntegrationBase.t.sol';

/// @notice The fee hook on the live SPY/USDG pool through the real PoolManager
contract IntegrationStarrHook is IntegrationBase {
  uint256 internal constant _AMOUNT_IN = 0.01e18;

  IPoolManager internal _pm;
  PoolKey internal _key;
  PoolSwapTest internal _swapper;

  function setUp() public override {
    super.setUp();
    _pm = IPoolManager(_config.poolManager);
    _key = PoolKey(
      Currency.wrap(_config.currency0),
      Currency.wrap(_config.currency1),
      LPFeeLibrary.DYNAMIC_FEE_FLAG,
      _config.tickSpacing,
      IHooks(address(_hook))
    );
    _swapper = new PoolSwapTest(_pm);
    PoolModifyLiquidityTest _liquidity = new PoolModifyLiquidityTest(_pm);

    deal(_config.currency0, address(this), 10e18);
    deal(_config.currency1, address(this), 10_000e6);
    IERC20(_config.currency0).approve(address(_swapper), type(uint256).max);
    IERC20(_config.currency1).approve(address(_swapper), type(uint256).max);
    IERC20(_config.currency0).approve(address(_liquidity), type(uint256).max);
    IERC20(_config.currency1).approve(address(_liquidity), type(uint256).max);

    (, int24 _tick,,) = StateLibrary.getSlot0(_pm, _key.toId());
    int24 _center = _tick - (_tick % _config.tickSpacing);
    _liquidity.modifyLiquidity(_key, ModifyLiquidityParams(_center - 600, _center + 600, 1e14, 0), '');
  }

  function test_Swap_RevertsBeforeTheFirstPoke() external {
    vm.expectRevert(
      abi.encodeWithSelector(
        CustomRevert.WrappedError.selector,
        address(_hook),
        IHooks.beforeSwap.selector,
        abi.encodeWithSelector(IStarrHook.StarrHook_Frozen.selector),
        abi.encodeWithSelector(Hooks.HookCallFailed.selector)
      )
    );
    _swap();
  }

  function test_Swap_ChargesTheNotchFeeAfterAPoke() external {
    _seed();
    _oracle.poke(address(_basket));
    (uint8 _notch, bool _frozen) = _oracle.riskOf(address(_basket));
    console.log('notch / frozen', _notch, _frozen);
    assertFalse(_frozen, 'basket frozen: stale feed, paused token or weekend gap');

    uint256 _before = IERC20(_config.currency0).balanceOf(address(this));
    uint256 _usdgBefore = IERC20(_config.currency1).balanceOf(address(this));
    _swap();
    assertEq(_before - IERC20(_config.currency0).balanceOf(address(this)), _AMOUNT_IN, 'swapper SPY out');

    // Unseated, the manager fee is the cap on the USDG output, escrowed as claims for the auction's drip
    uint256 _managerFee = _pm.balanceOf(address(_hook.SEAT()), _key.currency1.toId());
    uint256 _usdgOut = IERC20(_config.currency1).balanceOf(address(this)) - _usdgBefore;
    assertGt(_managerFee, 0);
    assertEq(_managerFee, (_usdgOut + _managerFee) * 500 / 1e6, 'manager fee');

    // Growth is the fee on the input, per unit of liquidity; the pool's only liquidity is this test's
    (uint256 _growth0,) = StateLibrary.getFeeGrowthGlobals(_pm, _key.toId());
    uint256 _feePaid = (_growth0 * StateLibrary.getLiquidity(_pm, _key.toId())) >> 128;
    uint24 _fee = _hook.feeByNotch(_notch);
    console.log('fee pips / fee paid', _fee, _feePaid);
    assertGt(_feePaid, 0);
    assertApproxEqAbs(_feePaid, (_AMOUNT_IN * _fee) / 1e6, 2);
  }

  function _seedDays() internal pure override returns (uint40) {
    return 5;
  }

  function _swap() internal {
    _swapper.swap(
      _key,
      SwapParams(true, -int256(_AMOUNT_IN), TickMath.MIN_SQRT_PRICE + 1),
      PoolSwapTest.TestSettings(false, false),
      ''
    );
  }
}
