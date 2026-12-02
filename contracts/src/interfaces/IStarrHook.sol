// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';

/// @title IStarrHook
/// @notice Dynamic-fee hook that prices swaps by a basket's risk notch, pays that fee to LPs or, during a seat term,
///         to the seat holder instead, and halts swaps while the grade is frozen
interface IStarrHook {
  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when the basket's grade is frozen, including a basket that was never poked
  error StarrHook_Frozen();

  /// @notice Thrown when a pool is initialized with a key other than the bound one
  error StarrHook_InvalidPoolKey();

  /// @notice Thrown when the fee schedule is not monotone non-decreasing or a fee exceeds 999,998 pips
  error StarrHook_InvalidFees();

  /// @notice Thrown when a required address is zero
  error StarrHook_ZeroAddress();

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the risk reader
  /// @return _riskReader The risk reader
  function RISK_READER() external view returns (IRiskReader _riskReader);

  /// @notice Returns the graded basket
  /// @return _basket The basket
  function BASKET() external view returns (address _basket);

  /// @notice Returns the bound pool's currency0
  /// @return _currency0 The currency0
  function CURRENCY0() external view returns (Currency _currency0);

  /// @notice Returns the bound pool's currency1
  /// @return _currency1 The currency1
  function CURRENCY1() external view returns (Currency _currency1);

  /// @notice Returns the bound pool's tick spacing
  /// @return _tickSpacing The tick spacing
  function TICK_SPACING() external view returns (int24 _tickSpacing);

  /// @notice Returns the seat auction the hook deployed for its pool, which names the manager
  /// @return _seat The seat auction
  function SEAT() external view returns (IStarrSeatAuction _seat);

  /*///////////////////////////////////////////////////////////////
                              LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the swap fee for a notch
  /// @dev Notches above 11 read as 11
  /// @param _notch The risk notch, from 0 = A+ to 11 = D-
  /// @return _fee The fee in pips
  function feeByNotch(uint8 _notch) external view returns (uint24 _fee);
}
