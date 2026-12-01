// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from '@uniswap/v4-core/src/types/BeforeSwapDelta.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {SwapParams} from '@uniswap/v4-core/src/types/PoolOperation.sol';
import {BaseHook} from '@uniswap/v4-hooks-public/src/base/BaseHook.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrHook} from 'interfaces/IStarrHook.sol';

/// @title StarrHook
/// @notice Charges each swap the LP fee of the basket's risk notch and reverts while the grade is frozen
/// @dev Stateless: all configuration is immutable and no callback returns a delta
contract StarrHook is BaseHook, IStarrHook {
  /// @notice Number of risk notches, 0 = A+ to 11 = D-
  uint256 internal constant _NOTCHES = 12;
  /// @notice Bits per packed fee; 20 bits hold MAX_LP_FEE
  uint256 internal constant _FEE_BITS = 20;
  /// @notice Mask for one packed fee
  uint256 internal constant _FEE_MASK = (1 << _FEE_BITS) - 1;

  /// @inheritdoc IStarrHook
  IRiskReader public immutable RISK_READER;

  /// @inheritdoc IStarrHook
  address public immutable BASKET;

  /// @inheritdoc IStarrHook
  Currency public immutable CURRENCY0;

  /// @inheritdoc IStarrHook
  Currency public immutable CURRENCY1;

  /// @inheritdoc IStarrHook
  int24 public immutable TICK_SPACING;

  /// @notice The 12 fees, 20 bits each, notch 0 in the lowest bits
  uint256 internal immutable _FEES;

  /// @notice Binds the hook to one pool, one basket and an immutable fee schedule
  /// @param _poolManager The PoolManager
  /// @param _riskReader The risk reader
  /// @param _basket The graded basket
  /// @param _currency0 The bound pool's currency0
  /// @param _currency1 The bound pool's currency1
  /// @param _tickSpacing The bound pool's tick spacing
  /// @param _fees The LP fee per notch in pips, monotone non-decreasing and at most MAX_LP_FEE
  constructor(
    IPoolManager _poolManager,
    IRiskReader _riskReader,
    address _basket,
    Currency _currency0,
    Currency _currency1,
    int24 _tickSpacing,
    uint24[12] memory _fees
  ) BaseHook(_poolManager) {
    // currencies may be zero: currency0 can be the native token
    if (address(_poolManager) == address(0) || address(_riskReader) == address(0) || _basket == address(0)) {
      revert StarrHook_ZeroAddress();
    }

    uint256 _packed;
    uint24 _previous;
    for (uint256 _i; _i < _NOTCHES; ++_i) {
      if (_fees[_i] < _previous || _fees[_i] > LPFeeLibrary.MAX_LP_FEE) revert StarrHook_InvalidFees();
      _previous = _fees[_i];
      _packed |= uint256(_fees[_i]) << (_i * _FEE_BITS);
    }

    RISK_READER = _riskReader;
    BASKET = _basket;
    CURRENCY0 = _currency0;
    CURRENCY1 = _currency1;
    TICK_SPACING = _tickSpacing;
    _FEES = _packed;
  }

  /// @inheritdoc IStarrHook
  function feeByNotch(uint8 _notch) public view returns (uint24 _fee) {
    uint256 _index = _notch >= _NOTCHES ? _NOTCHES - 1 : _notch;
    // forge-lint: disable-next-line(unsafe-typecast)
    _fee = uint24((_FEES >> (_index * _FEE_BITS)) & _FEE_MASK);
  }

  /// @inheritdoc BaseHook
  function getHookPermissions() public pure override returns (Hooks.Permissions memory _permissions) {
    _permissions.beforeInitialize = true;
    _permissions.beforeSwap = true;
  }

  /// @inheritdoc BaseHook
  /// @dev Binds the hook to one pool; static-fee pools would silently ignore the override
  function _beforeInitialize(address, PoolKey calldata _key, uint160) internal view override returns (bytes4) {
    if (
      Currency.unwrap(_key.currency0) != Currency.unwrap(CURRENCY0)
        || Currency.unwrap(_key.currency1) != Currency.unwrap(CURRENCY1) || _key.tickSpacing != TICK_SPACING
        || _key.fee != LPFeeLibrary.DYNAMIC_FEE_FLAG
    ) revert StarrHook_InvalidPoolKey();
    return this.beforeInitialize.selector;
  }

  /// @inheritdoc BaseHook
  /// @dev Halts swaps while frozen (LP exits are not hooked); otherwise overrides the fee for this swap only
  function _beforeSwap(
    address,
    PoolKey calldata,
    SwapParams calldata,
    bytes calldata
  ) internal view override returns (bytes4, BeforeSwapDelta, uint24) {
    (uint8 _notch, bool _frozen) = RISK_READER.riskOf(BASKET);
    if (_frozen) revert StarrHook_Frozen();
    return
      (this.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, feeByNotch(_notch) | LPFeeLibrary.OVERRIDE_FEE_FLAG);
  }
}
