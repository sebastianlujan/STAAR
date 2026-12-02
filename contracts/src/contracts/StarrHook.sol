// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {BaseHook} from '@openzeppelin/uniswap-hooks/base/BaseHook.sol';
import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {SafeCast} from '@uniswap/v4-core/src/libraries/SafeCast.sol';
import {BalanceDelta} from '@uniswap/v4-core/src/types/BalanceDelta.sol';
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from '@uniswap/v4-core/src/types/BeforeSwapDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {ModifyLiquidityParams, SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {StarrSeatAuction} from 'contracts/StarrSeatAuction.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrBasketRegistry} from 'interfaces/IStarrBasketRegistry.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {NavLib} from 'libraries/NavLib.sol';
import {ERC20} from 'solady/tokens/ERC20.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';

/// @title StarrHook
/// @notice The one hook of every basket pool: charges each swap the fee of the basket's risk notch, and reverts while
///         the grade is frozen. The fee goes to LPs, or during a seat term to the seat holder, with the LP fee set to
///         zero. Before every swap and liquidity change it has the seat pay the rent accrued so far to the liquidity
///         in range. Anyone can create a basket's pool, but only at the basket's NAV
/// @dev Stateless: all configuration is immutable, and a pool's basket is its currency0. Both swap callbacks read the
///      same seat and grade, which nothing can change inside one swap. Only `afterSwap` returns a delta, the seated
///      fee, which it settles in the same callback by minting ERC-6909 claims to the manager
contract StarrHook is BaseHook, IStarrHook {
  /// @notice Number of risk notches, 0 = A+ to 11 = D-
  uint256 internal constant _NOTCHES = 12;
  /// @notice Bits per packed fee; 20 bits hold MAX_LP_FEE
  uint256 internal constant _FEE_BITS = 20;
  /// @notice Mask for one packed fee
  uint256 internal constant _FEE_MASK = (1 << _FEE_BITS) - 1;
  /// @notice The highest notch fee, in pips. A 100% swap fee makes every exact-output swap revert in v4
  ///         (`InvalidFeeForExactOut`); 999,998 keeps the swap fee below 100% under any protocol fee, since the
  ///         maximum 1,000 pips adds 1,000 - floor(1,000 * 999,998 / 1e6) = 1 pip
  uint24 internal constant _MAX_FEE = 999_998;
  /// @notice The initial pool price may differ from the basket's NAV price by at most 1/100 of it
  uint256 internal constant _NAV_BAND = 100;
  /// @notice Baskets are ERC-20 shares with 18 decimals, and NAV is a WAD price
  uint8 internal constant _BASKET_DECIMALS = 18;

  /// @inheritdoc IStarrHook
  IRiskReader public immutable RISK_READER;

  /// @inheritdoc IStarrHook
  IStarrBasketRegistry public immutable REGISTRY;

  /// @inheritdoc IStarrHook
  Currency public immutable QUOTE;

  /// @inheritdoc IStarrHook
  int24 public immutable TICK_SPACING;

  /// @inheritdoc IStarrHook
  IStarrSeatAuction public immutable SEATS;

  /// @notice The 12 fees, 20 bits each, notch 0 in the lowest bits
  uint256 internal immutable _FEES;

  /// @notice Fixes the oracle, the basket registry, the quote, the tick spacing and the fee schedule of every basket
  ///         pool, and deploys the seat auction of every basket
  /// @param _poolManager The PoolManager
  /// @param _riskReader The risk oracle, which also holds each leg's feed
  /// @param _registry The basket factory
  /// @param _quote Every basket pool's currency1
  /// @param _tickSpacing Every basket pool's tick spacing
  /// @param _fees The LP fee per notch in pips, monotone non-decreasing and at most 999,998
  /// @param _seat The seat auction's durations, bid floor per notch and keeper tip
  constructor(
    IPoolManager _poolManager,
    IRiskReader _riskReader,
    IStarrBasketRegistry _registry,
    Currency _quote,
    int24 _tickSpacing,
    uint24[12] memory _fees,
    IStarrSeatAuction.Config memory _seat
  ) BaseHook(_poolManager) {
    if (
      address(_poolManager) == address(0) || address(_riskReader) == address(0) || address(_registry) == address(0)
        || Currency.unwrap(_quote) == address(0)
    ) revert StarrHook_ZeroAddress();

    uint256 _packed;
    uint24 _previous;
    for (uint256 _i; _i < _NOTCHES; ++_i) {
      if (_fees[_i] < _previous || _fees[_i] > _MAX_FEE) revert StarrHook_InvalidFees();
      _previous = _fees[_i];
      _packed |= uint256(_fees[_i]) << (_i * _FEE_BITS);
    }

    RISK_READER = _riskReader;
    REGISTRY = _registry;
    QUOTE = _quote;
    TICK_SPACING = _tickSpacing;
    _FEES = _packed;
    // The auction is bound to this hook's pools at deploy, so the link has no owner and cannot change
    SEATS = new StarrSeatAuction(_poolManager, _riskReader, address(this), _quote, _tickSpacing, _seat);
  }

  /// @inheritdoc IStarrHook
  function feeByNotch(uint8 _notch) public view returns (uint24 _fee) {
    uint256 _index = _notch >= _NOTCHES ? _NOTCHES - 1 : _notch;
    // forge-lint: disable-next-line(unsafe-typecast)
    _fee = uint24((_FEES >> (_index * _FEE_BITS)) & _FEE_MASK);
  }

  /// @inheritdoc IStarrHook
  function poolKeyOf(address _basket) external view returns (PoolKey memory _key) {
    _key = PoolKey({
      currency0: Currency.wrap(_basket),
      currency1: QUOTE,
      fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
      tickSpacing: TICK_SPACING,
      hooks: IHooks(address(this))
    });
  }

  /// @inheritdoc BaseHook
  function getHookPermissions() public pure override returns (Hooks.Permissions memory _permissions) {
    _permissions.beforeInitialize = true;
    _permissions.beforeAddLiquidity = true;
    _permissions.beforeRemoveLiquidity = true;
    _permissions.beforeSwap = true;
    _permissions.afterSwap = true;
    _permissions.afterSwapReturnDelta = true;
  }

  /// @inheritdoc BaseHook
  /// @dev While seated, takes `abs(unspecified delta) * feeByNotch(notch) / 1e6`, rounded down, from the swapper on
  ///      the unspecified currency. Minting the claims books the same amount against the hook, so its delta nets to
  ///      zero, and the manager's code never runs
  function _afterSwap(
    address,
    PoolKey calldata _key,
    SwapParams calldata _params,
    BalanceDelta _delta,
    bytes calldata
  ) internal override returns (bytes4, int128) {
    // The basket is read from calldata twice, a local would put the function past the stack limit
    address _manager = SEATS.manager(Currency.unwrap(_key.currency0));
    if (_manager == address(0)) return (this.afterSwap.selector, 0);
    (uint8 _notch,) = RISK_READER.riskOf(Currency.unwrap(_key.currency0));
    bool _unspecified1 = (_params.amountSpecified < 0) == _params.zeroForOne;
    int256 _amount = _unspecified1 ? _delta.amount1() : _delta.amount0();
    uint256 _fee = FixedPointMathLib.abs(_amount) * feeByNotch(_notch) / 1e6;
    if (_fee != 0) poolManager.mint(_manager, (_unspecified1 ? _key.currency1 : _key.currency0).toId(), _fee);
    return (this.afterSwap.selector, SafeCast.toInt128(_fee));
  }

  /// @inheritdoc BaseHook
  /// @dev Admits only `poolKeyOf` a factory basket, so every pool's currency0 is a graded basket; static-fee pools
  ///      would silently ignore the override. The price check compares prices, not sqrt prices, with 512-bit products,
  ///      against a NAV from fresh, positive feeds. It anchors only the opening price: until liquidity is added, a
  ///      swap moves an empty pool's price anywhere for free, so LPs must compare the pool price with NAV before
  ///      adding liquidity (the app shows both)
  function _beforeInitialize(
    address,
    PoolKey calldata _key,
    uint160 _sqrtPriceX96
  ) internal view override returns (bytes4) {
    address _basket = Currency.unwrap(_key.currency0);
    if (
      Currency.unwrap(_key.currency1) != Currency.unwrap(QUOTE) || _key.tickSpacing != TICK_SPACING
        || _key.fee != LPFeeLibrary.DYNAMIC_FEE_FLAG || !REGISTRY.isBasket(_basket)
    ) revert StarrHook_InvalidPoolKey();

    uint160 _navSqrtPriceX96 = NavLib.sqrtPriceX96(
      NavLib.nav(_basket, IRiskSampler(address(RISK_READER))),
      _BASKET_DECIMALS,
      _BASKET_DECIMALS,
      ERC20(Currency.unwrap(QUOTE)).decimals()
    );
    uint256 _price = FixedPointMathLib.fullMulDiv(_sqrtPriceX96, _sqrtPriceX96, 1 << 96);
    uint256 _navPrice = FixedPointMathLib.fullMulDiv(_navSqrtPriceX96, _navSqrtPriceX96, 1 << 96);
    if (FixedPointMathLib.dist(_price, _navPrice) * _NAV_BAND > _navPrice) revert StarrHook_InvalidPrice();
    return this.beforeInitialize.selector;
  }

  /// @inheritdoc BaseHook
  /// @dev Pays the rent accrued so far to the liquidity in range before the new position joins it
  function _beforeAddLiquidity(
    address,
    PoolKey calldata _key,
    ModifyLiquidityParams calldata,
    bytes calldata
  ) internal override returns (bytes4) {
    _accrue(_key);
    return this.beforeAddLiquidity.selector;
  }

  /// @inheritdoc BaseHook
  /// @dev Pays the rent accrued so far to the liquidity in range, the leaving position included. Never reverts and
  ///      reads no grade, so LP exits always work
  function _beforeRemoveLiquidity(
    address,
    PoolKey calldata _key,
    ModifyLiquidityParams calldata,
    bytes calldata
  ) internal override returns (bytes4) {
    _accrue(_key);
    return this.beforeRemoveLiquidity.selector;
  }

  /// @inheritdoc BaseHook
  /// @dev Halts swaps while frozen (LP exits still work); otherwise pays the rent accrued so far to the liquidity in
  ///      range before the price moves, and overrides the LP fee for this swap only: the notch fee, or zero while a
  ///      manager is seated and `afterSwap` charges the fee instead
  function _beforeSwap(
    address,
    PoolKey calldata _key,
    SwapParams calldata,
    bytes calldata
  ) internal override returns (bytes4, BeforeSwapDelta, uint24) {
    address _basket = Currency.unwrap(_key.currency0);
    (uint8 _notch, bool _frozen) = RISK_READER.riskOf(_basket);
    if (_frozen) revert StarrHook_Frozen();
    _accrue(_key);
    uint24 _fee = SEATS.manager(_basket) == address(0) ? feeByNotch(_notch) : 0;
    return (this.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, _fee | LPFeeLibrary.OVERRIDE_FEE_FLAG);
  }

  /// @notice Has the seat pay a basket's rent accrued since the last payout to its pool's liquidity in range
  /// @dev A failing accrual (a paused or blocklisting quote, anything) leaves the rent due and never stops a swap or
  ///      an LP. Running it out of gas cannot skip it on purpose: the 1/64 of the gas it leaves cannot finish the rest
  ///      of a swap or liquidity change
  /// @param _key The pool's key, whose currency0 is the basket
  function _accrue(PoolKey calldata _key) internal {
    try SEATS.accrue(Currency.unwrap(_key.currency0)) {} catch {}
  }
}
