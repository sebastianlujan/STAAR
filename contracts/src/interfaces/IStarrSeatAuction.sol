// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';

/// @title IStarrSeatAuction
/// @notice English auction for the pool's fee rights, floored at the rent for the basket's risk notch. The seat holder
///         earns the pool's whole grade-priced fee for a term; the rent it pays drips to in-range LPs
interface IStarrSeatAuction {
  /*///////////////////////////////////////////////////////////////
                            STRUCTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Constructor parameters, immutable after deploy
  /// @param auctionDuration How long an auction runs from its first bid, in seconds
  /// @param termDuration How long a winner holds the seat, in seconds
  /// @param minRent The bid floor per notch, in currency1 units, non-decreasing in notch
  struct Config {
    uint40 auctionDuration;
    uint40 termDuration;
    uint256[12] minRent;
  }

  /// @notice The seat holder's term
  /// @param manager The seat holder
  /// @param end When the term ends
  struct Term {
    address manager;
    uint40 end;
  }

  /// @notice The open auction
  /// @param bidder The high bidder
  /// @param end When bidding closes
  /// @param amount The high bid, in currency1 units
  struct Auction {
    address bidder;
    uint40 end;
    uint256 amount;
  }

  /*///////////////////////////////////////////////////////////////
                            EVENTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Emitted when a bid becomes the high bid
  /// @param _bidder The bidder
  /// @param _amount The bid, in currency1 units
  /// @param _end When bidding closes, after any extension
  event BidPlaced(address indexed _bidder, uint256 _amount, uint40 _end);

  /// @notice Emitted when an auction is settled and its winner seated
  /// @param _manager The winner
  /// @param _rent The winning bid, in currency1 units
  /// @param _termEnd When the term ends
  event Settled(address indexed _manager, uint256 _rent, uint40 _termEnd);

  /// @notice Emitted when an outbid bidder withdraws a refund
  /// @param _bidder The bidder
  /// @param _amount The refund, in currency1 units
  event RefundWithdrawn(address indexed _bidder, uint256 _amount);

  /// @notice Emitted when vested rent is donated to in-range LPs
  /// @param _rent The rent donated, in currency1 units
  event Dripped(uint256 _rent);

  /// @notice Emitted when an account turns its fee claims into tokens
  /// @param _owner The account whose claims were burned and who received the tokens
  /// @param _currency The currency claimed
  /// @param _amount The amount claimed
  event FeesClaimed(address indexed _owner, Currency _currency, uint256 _amount);

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when an address is zero, a duration is 0 or above 365 days, or `minRent` starts at 0 or decreases
  error StarrSeatAuction_InvalidConfig();

  /// @notice Thrown when the basket's grade is frozen, including a basket that was never poked
  error StarrSeatAuction_Frozen();

  /// @notice Thrown when bidding while a term is active
  error StarrSeatAuction_TermActive();

  /// @notice Thrown when bidding after the auction end
  error StarrSeatAuction_AuctionEnded();

  /// @notice Thrown when settling without an open auction
  error StarrSeatAuction_NoAuction();

  /// @notice Thrown when settling before the auction end
  error StarrSeatAuction_AuctionNotEnded();

  /// @notice Thrown when a bid is below the notch floor or less than 5% over the high bid
  error StarrSeatAuction_BidTooLow();

  /// @notice Thrown when bidding for a basket whose pool is not initialized
  error StarrSeatAuction_PoolNotInitialized();

  /*///////////////////////////////////////////////////////////////
                              LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Bids for the next term, opening an auction if none is open, and pulls `_amount` of currency1
  /// @dev The basket's pool must be initialized. Floor: the notch's `minRent` and 5% over the high bid. A bid in the
  ///      last 5 minutes extends the end
  /// @param _amount The bid, in currency1 units
  function bid(uint256 _amount) external;

  /// @notice Seats the high bidder for `TERM_DURATION` and closes the auction
  /// @dev Anyone may call it once the auction has ended; it reads no oracle
  function settle() external;

  /// @notice Pays the caller's refund
  function withdrawRefund() external;

  /// @notice Donates the vested rent to in-range LPs through `PoolManager.donate`
  /// @dev Anyone may call it. Rent vests linearly over the term, and undonated rent carries over to the next term.
  ///      One call donates at most `(rent + carry) * min(time since the last drip, 1 hour) / TERM_DURATION`, so
  ///      liquidity added just before it captures at most one hour's share; the rest stays due. With nothing due or
  ///      no liquidity in range it returns without effect, leaving the rent in escrow
  function drip() external;

  /// @notice Burns the caller's ERC-6909 fee claims and pays the caller the tokens
  /// @dev The caller must first make this auction its operator with `PoolManager.setOperator`, or approve it for the
  ///      claim's id. Claims are only ever burned from the caller
  /// @param _currency The currency to claim
  /// @param _amount The amount to claim
  function claimFees(Currency _currency, uint256 _amount) external;

  /*///////////////////////////////////////////////////////////////
                            VARIABLES
  //////////////////////////////////////////////////////////////*/
  /// @notice Returns the hook of every basket pool, which deployed this auction
  /// @return _hook The hook
  function HOOK() external view returns (address _hook);

  /// @notice Returns how long an auction runs from its first bid
  /// @return _duration The duration, in seconds
  function AUCTION_DURATION() external view returns (uint40 _duration);

  /// @notice Returns how long a winner holds the seat
  /// @return _duration The duration, in seconds
  function TERM_DURATION() external view returns (uint40 _duration);

  /// @notice Returns the bid floor for a notch
  /// @dev Notches above 11 read as 11
  /// @param _notch The risk notch, from 0 = A+ to 11 = D-
  /// @return _rent The floor, in currency1 units
  function minRent(uint8 _notch) external view returns (uint256 _rent);

  /// @notice Returns a bidder's withdrawable refund
  /// @param _bidder The bidder
  /// @return _amount The refund, in currency1 units
  function refunds(address _bidder) external view returns (uint256 _amount);

  /// @notice Returns the seat holder, who earns the pool's whole grade fee on each swap
  /// @dev Zero outside a term, when LPs earn the grade fee directly
  /// @return _manager The manager of the active term, or zero
  function manager() external view returns (address _manager);

  /// @notice Returns the open auction, zeroed when none is open
  /// @return _auction The auction
  function auction() external view returns (Auction memory _auction);

  /// @notice Returns the current or last term
  /// @return _term The term
  function term() external view returns (Term memory _term);
}
