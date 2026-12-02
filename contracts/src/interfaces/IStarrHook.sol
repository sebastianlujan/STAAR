// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrBasketRegistry} from 'interfaces/IStarrBasketRegistry.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';

/// @title IStarrHook
/// @notice Dynamic-fee hook of every basket pool: prices swaps by the basket's risk notch, pays that fee to LPs or,
///         during a seat term, to the seat holder instead, and halts swaps while the grade is frozen
interface IStarrHook {
  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when the basket's grade is frozen, including a basket that was never poked
  error StarrHook_Frozen();

  /// @notice Thrown when a pool is initialized with a key other than `poolKeyOf` a factory basket
  error StarrHook_InvalidPoolKey();

  /// @notice Thrown when a pool is initialized at a price more than 1% away from the basket's NAV price
  error StarrHook_InvalidPrice();

  /// @notice Thrown when a pool is initialized while a leg's feed answers zero or less, or is older than the oracle's
  ///         freeze limit (25 hours, 73 hours on Saturday to Monday)
  /// @param _feed The leg's feed
  error StarrHook_InvalidFeed(address _feed);

  /// @notice Thrown when the fee schedule is not monotone non-decreasing or a fee exceeds 999,998 pips
  error StarrHook_InvalidFees();

  /// @notice Thrown when a required address is zero
  error StarrHook_ZeroAddress();

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the risk oracle, which grades each basket and holds each leg's feed
  /// @return _riskReader The risk reader
  function RISK_READER() external view returns (IRiskReader _riskReader);

  /// @notice Returns the basket factory, whose baskets are the only pools' currency0
  /// @return _registry The registry
  function REGISTRY() external view returns (IStarrBasketRegistry _registry);

  /// @notice Returns every basket pool's currency1
  /// @return _quote The quote
  function QUOTE() external view returns (Currency _quote);

  /// @notice Returns every basket pool's tick spacing
  /// @return _tickSpacing The tick spacing
  function TICK_SPACING() external view returns (int24 _tickSpacing);

  /// @notice Returns the seat auction the hook deployed for every basket, which names each basket's manager
  /// @return _seats The seat auction
  function SEATS() external view returns (IStarrSeatAuction _seats);

  /*///////////////////////////////////////////////////////////////
                              LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the swap fee for a notch
  /// @dev Notches above 11 read as 11
  /// @param _notch The risk notch, from 0 = A+ to 11 = D-
  /// @return _fee The fee in pips
  function feeByNotch(uint8 _notch) external view returns (uint24 _fee);

  /// @notice Returns a basket's pool key: the basket, the quote, the dynamic fee flag, the tick spacing and this hook
  /// @dev Pure derivation; the pool exists only once someone initializes it at the basket's NAV
  /// @param _basket The basket
  /// @return _key The pool key
  function poolKeyOf(address _basket) external view returns (PoolKey memory _key);
}
