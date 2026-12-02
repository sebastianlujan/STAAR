// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';

/// @title IStarrSeatAuction
/// @notice English auctions for each basket pool's fee rights, floored at the rent for the basket's risk notch. A
///         basket's seat holder earns its pool's whole grade-priced fee for a term; the rent it pays drips to that
///         pool's in-range LPs. One contract runs every basket's auction, keyed by the basket
interface IStarrSeatAuction {
  /*///////////////////////////////////////////////////////////////
                            STRUCTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Constructor parameters, immutable after deploy
  /// @param auctionDuration How long an auction runs from its first bid, in seconds
  /// @param termDuration How long a winner holds the seat, in seconds
  /// @param minRent The bid floor per notch, in currency1 units, non-decreasing in notch
  /// @param keeperTip The tip a drip pays its caller per 1-hour window out of the rent it moves, in currency1 units
  struct Config {
    uint40 auctionDuration;
    uint40 termDuration;
    uint256[12] minRent;
    uint256 keeperTip;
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
  /// @notice Emitted when a bid becomes a basket's high bid
  /// @param _basket The basket
  /// @param _bidder The bidder
  /// @param _amount The bid, in currency1 units
  /// @param _end When bidding closes, after any extension
  event BidPlaced(address indexed _basket, address indexed _bidder, uint256 _amount, uint40 _end);

  /// @notice Emitted when a basket's auction is settled and its winner seated
  /// @param _basket The basket
  /// @param _manager The winner
  /// @param _rent The winning bid, in currency1 units
  /// @param _termEnd When the term ends
  event Settled(address indexed _basket, address indexed _manager, uint256 _rent, uint40 _termEnd);

  /// @notice Emitted when an outbid bidder withdraws a refund
  /// @param _bidder The bidder
  /// @param _amount The refund, in currency1 units
  event RefundWithdrawn(address indexed _bidder, uint256 _amount);

  /// @notice Emitted when a basket's vested rent is donated to its pool's in-range LPs
  /// @param _basket The basket
  /// @param _rent The rent donated, in currency1 units, after the keeper tip
  event Dripped(address indexed _basket, uint256 _rent);

  /// @notice Emitted when a drip pays its caller a tip out of the basket's rent
  /// @param _basket The basket
  /// @param _keeper The caller of the drip
  /// @param _tip The tip, in currency1 units
  event Tipped(address indexed _basket, address indexed _keeper, uint256 _tip);

  /// @notice Emitted when an account turns its fee claims into tokens
  /// @param _owner The account whose claims were burned and who received the tokens
  /// @param _currency The currency claimed
  /// @param _amount The amount claimed
  event FeesClaimed(address indexed _owner, Currency _currency, uint256 _amount);

  /*///////////////////////////////////////////////////////////////
                            ERRORS
  //////////////////////////////////////////////////////////////*/
  /// @notice Thrown when an address is zero, a duration is 0 or above 365 days, `minRent` starts at 0 or decreases, or
  ///         a term's keeper tips, `keeperTip * termDuration / 1 hours`, are not below `minRent[0]`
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
  /// @notice Bids for a basket's next term, opening its auction if none is open, and pulls `_amount` of currency1
  /// @dev The basket's pool must be initialized. Floor: the notch's `minRent` and 5% over the high bid. A bid in the
  ///      last 5 minutes extends the end
  /// @param _basket The basket
  /// @param _amount The bid, in currency1 units
  function bid(address _basket, uint256 _amount) external;

  /// @notice Seats a basket's high bidder for `TERM_DURATION` and closes its auction
  /// @dev Anyone may call it once the auction has ended; it reads no oracle
  /// @param _basket The basket
  function settle(address _basket) external;

  /// @notice Pays the caller's refund
  function withdrawRefund() external;

  /// @notice Pokes a basket's grade, then donates its vested rent to its pool's in-range LPs through
  ///         `PoolManager.donate`, less a tip for the caller
  /// @dev Anyone may call it, and a reverting poke never stops it. Rent vests linearly over the term, and undonated
  ///      rent carries over to the next term. One call moves at most `(rent + carry) * min(time since the last drip,
  ///      1 hour) / TERM_DURATION`, so liquidity added just before it captures at most one hour's share; the rest
  ///      stays due. Of that, it pays the caller `KEEPER_TIP * min(time since the last drip, 1 hour) / 1 hour`, at
  ///      most the rent it moves, so tips never exceed `KEEPER_TIP` per hour however often it runs. With nothing due
  ///      or no liquidity in range it moves no rent and pays no tip, leaving the rent in escrow
  /// @param _basket The basket
  function drip(address _basket) external;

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

  /// @notice Returns the tip a drip pays its caller per 1-hour window, out of the rent it moves
  /// @return _tip The tip, in currency1 units
  function KEEPER_TIP() external view returns (uint256 _tip);

  /// @notice Returns the bid floor for a notch
  /// @dev Notches above 11 read as 11
  /// @param _notch The risk notch, from 0 = A+ to 11 = D-
  /// @return _rent The floor, in currency1 units
  function minRent(uint8 _notch) external view returns (uint256 _rent);

  /// @notice Returns a bidder's withdrawable refund
  /// @param _bidder The bidder
  /// @return _amount The refund, in currency1 units
  function refunds(address _bidder) external view returns (uint256 _amount);

  /// @notice Returns a basket's seat holder, who earns its pool's whole grade fee on each swap
  /// @dev Zero outside a term, when LPs earn the grade fee directly
  /// @param _basket The basket
  /// @return _manager The manager of the active term, or zero
  function manager(address _basket) external view returns (address _manager);

  /// @notice Returns a basket's open auction, zeroed when none is open
  /// @param _basket The basket
  /// @return _auction The auction
  function auction(address _basket) external view returns (Auction memory _auction);

  /// @notice Returns a basket's current or last term
  /// @param _basket The basket
  /// @return _term The term
  function term(address _basket) external view returns (Term memory _term);
}
