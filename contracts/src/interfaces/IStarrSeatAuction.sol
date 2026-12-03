// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';

/// @title IStarrSeatAuction
/// @notice English auctions for each basket pool's fee rights, floored at the rent for the basket's risk notch. A
///         basket's seat holder earns its pool's whole grade-priced fee for a term; the rent it pays accrues to that
///         pool's in-range LPs over time. One contract runs every basket's auction, keyed by the basket
interface IStarrSeatAuction {
  /*///////////////////////////////////////////////////////////////
                            STRUCTS
  //////////////////////////////////////////////////////////////*/
  /// @notice Constructor parameters, immutable after deploy
  /// @param auctionDuration How long an auction runs from its first bid, in seconds
  /// @param termDuration How long a winner holds the seat, in seconds
  /// @param minRent The bid floor per notch, in currency1 units, non-decreasing in notch
  /// @param keeperTip The tip a drip pays its caller per hour since the last payout, at most one hour's, out of the
  ///        rent it moves, in currency1 units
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

  /// @notice Emitted when activation expires and the full winning bid becomes withdrawable
  /// @param _basket The basket
  /// @param _bidder The high bidder whose bid was refunded
  /// @param _amount The credit in currency1 units
  event AuctionExpired(address indexed _basket, address indexed _bidder, uint256 _amount);

  /// @notice Emitted when a bidder withdraws a refund
  /// @param _bidder The bidder
  /// @param _amount The refund, in currency1 units
  event RefundWithdrawn(address indexed _bidder, uint256 _amount);

  /// @notice Emitted when a basket's vested rent is donated to its pool's in-range LPs, by an accrual or a drip
  /// @param _basket The basket
  /// @param _rent The rent donated, in currency1 units, after any keeper tip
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

  /// @notice Thrown when a bid is below the notch floor, the opening LVR rent, or less than 5% over the high bid
  error StarrSeatAuction_BidTooLow();

  /// @notice Thrown when bidding for a basket whose pool is not initialized
  error StarrSeatAuction_PoolNotInitialized();

  /// @notice Thrown when anyone but the hook calls `accrue`
  error StarrSeatAuction_NotHook();

  /// @notice Thrown when the PoolManager credits less than the rent donated, which would leave the donation unpaid
  error StarrSeatAuction_RentUnderpaid();

  /*///////////////////////////////////////////////////////////////
                              LOGIC
  //////////////////////////////////////////////////////////////*/
  /// @notice Bids for a basket's next term, opening its auction if none is open, and pulls `_amount` of currency1
  /// @dev The basket's pool must be initialized. Floor: the notch's `minRent`, the `lvrRent` snapshotted by the bid
  ///      that opened the auction, and 5% over the high bid. A bid in the last 5 minutes extends the end
  /// @param _basket The basket
  /// @param _amount The bid, in currency1 units
  function bid(address _basket, uint256 _amount) external;

  /// @notice Finalizes a basket's auction permissionlessly after bidding closes
  /// @dev Before the activation deadline the grade must be healthy. At or after the deadline the winning
  ///      bid is credited to refunds without consulting the oracle or changing previously earned rent.
  /// @param _basket The basket
  function settle(address _basket) external;

  /// @notice Pays the caller's refund
  function withdrawRefund() external;

  /// @notice Pokes a basket's grade, then donates the rent accrued since the last payout to its pool's in-range LPs
  ///         through `PoolManager.donate`, less a tip for the caller
  /// @dev Anyone may call it, and a reverting poke never stops it. It moves what `accrue` would, for pools idle since
  ///      their last swap or liquidity change. Of that, it pays the caller `KEEPER_TIP * min(time since the last
  ///      payout, 1 hour) / 1 hour`, at most the rent it moves, so tips never exceed `KEEPER_TIP` per hour however
  ///      often it runs. With nothing due it moves nothing and pays no tip; with no liquidity in range it moves the
  ///      vested rent to the carry and pays no tip
  /// @param _basket The basket
  function drip(address _basket) external;

  /// @notice Donates the rent a basket accrued since the last payout to its pool's in-range LPs, inside the caller's
  ///         unlock, with no tip
  /// @dev Only the hook calls it, before every swap and liquidity change, so rent always reaches the liquidity that
  ///      was in range while it accrued. Rent vests linearly over the term, and rent left at the next settle carries
  ///      over; the carry pays out its share of the time since the last payout, `carry * time / TERM_DURATION`,
  ///      rounded up. Pays out at most once per block. With no liquidity in range the vested rent joins the carry
  ///      instead, so the next liquidity in range earns it only over time
  /// @param _basket The basket
  function accrue(address _basket) external;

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

  /// @notice Duration after bidding ends during which the winning seat can be activated
  /// @return _duration The activation window in seconds
  function ACTIVATION_WINDOW() external view returns (uint40 _duration);

  /// @notice Returns how long a winner holds the seat
  /// @return _duration The duration, in seconds
  function TERM_DURATION() external view returns (uint40 _duration);

  /// @notice Returns the tip a drip pays its caller per hour since the last payout, out of the rent it moves
  /// @return _tip The tip, in currency1 units
  function KEEPER_TIP() external view returns (uint256 _tip);

  /// @notice Returns the bid floor for a notch
  /// @dev Notches above 11 read as 11
  /// @param _notch The risk notch, from 0 = A+ to 11 = D-
  /// @return _rent The floor, in currency1 units
  function minRent(uint8 _notch) external view returns (uint256 _rent);

  /// @notice Returns the LVR part of a basket's next bid floor: the term's loss-versus-rebalancing of the pool's
  ///         in-range liquidity, `sigma^2 * L * sqrtP / 4 * TERM_DURATION / 365 days`, rounded up
  /// @dev The value the opening bid snapshotted while an auction is open, else the live value
  /// @param _basket The basket
  /// @return _rent The rent, in currency1 units
  function lvrRent(address _basket) external view returns (uint256 _rent);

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
