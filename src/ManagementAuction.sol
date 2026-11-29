// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {TJARRegistry} from "./TJARRegistry.sol";
import {IERC20Minimal} from "./interfaces/IERC20Minimal.sol";

/// @title ManagementAuction
/// @notice English auctions for the right to manage a TJAR for a fixed term.
///         The winning bid is rent paid up front for the term and goes to the TJAR's rent recipient
///         (the LP side). Managers earn it back through the management fee the hook charges on swaps.
/// @dev A new auction can only start once the current term has ended, so a sitting manager is never cut off early.
///      Outbid amounts are credited for withdrawal (pull pattern). Late bids extend the auction (anti-sniping).
contract ManagementAuction {
    struct Auction {
        uint64 endsAt;
        bool settled;
        address highBidder;
        uint256 highBid;
    }

    uint16 internal constant BPS = 10_000;

    TJARRegistry public immutable registry;
    IERC20Minimal public immutable bidToken;

    address public owner;
    uint64 public auctionDuration;
    uint64 public termLength;
    uint64 public extensionWindow;
    uint16 public minIncrementBps;

    mapping(uint256 id => Auction) public auctions;
    mapping(uint256 id => uint256) public reservePrice;
    mapping(uint256 id => address) public rentRecipient;
    mapping(address bidder => uint256) public refunds;

    event OwnerTransferred(address indexed newOwner);
    event ConfigSet(uint64 auctionDuration, uint64 termLength, uint64 extensionWindow, uint16 minIncrementBps);
    event MarketSet(uint256 indexed id, uint256 reservePrice, address rentRecipient);
    event AuctionStarted(uint256 indexed id, uint64 endsAt);
    event BidPlaced(uint256 indexed id, address indexed bidder, uint256 amount, uint64 endsAt);
    event AuctionSettled(uint256 indexed id, address indexed winner, uint256 rent, uint64 termEnds);
    event RefundWithdrawn(address indexed bidder, uint256 amount);

    error NotOwner();
    error NoRecipient();
    error TermActive();
    error AuctionActive();
    error AuctionNotActive();
    error AuctionNotEnded();
    error AlreadySettled();
    error BidTooLow();
    error TransferFailed();
    error InvalidConfig();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(
        address _owner,
        TJARRegistry _registry,
        IERC20Minimal _bidToken,
        uint64 _auctionDuration,
        uint64 _termLength,
        uint64 _extensionWindow,
        uint16 _minIncrementBps
    ) {
        owner = _owner;
        registry = _registry;
        bidToken = _bidToken;
        _setConfig(_auctionDuration, _termLength, _extensionWindow, _minIncrementBps);
        emit OwnerTransferred(_owner);
    }

    // ---------------------------------------------------------------------------------------------
    // Admin
    // ---------------------------------------------------------------------------------------------

    function transferOwnership(address newOwner) external onlyOwner {
        owner = newOwner;
        emit OwnerTransferred(newOwner);
    }

    function setConfig(uint64 _auctionDuration, uint64 _termLength, uint64 _extensionWindow, uint16 _minIncrementBps)
        external
        onlyOwner
    {
        _setConfig(_auctionDuration, _termLength, _extensionWindow, _minIncrementBps);
    }

    function setMarket(uint256 id, uint256 _reservePrice, address _rentRecipient) external onlyOwner {
        registry.getTJAR(id); // reverts for unknown ids
        reservePrice[id] = _reservePrice;
        rentRecipient[id] = _rentRecipient;
        emit MarketSet(id, _reservePrice, _rentRecipient);
    }

    // ---------------------------------------------------------------------------------------------
    // Auction lifecycle
    // ---------------------------------------------------------------------------------------------

    /// @notice Open bidding for the next management term of TJAR `id`. Anyone can call it.
    function start(uint256 id) external {
        if (rentRecipient[id] == address(0)) revert NoRecipient();
        if (registry.activeManager(id) != address(0)) revert TermActive();
        Auction storage a = auctions[id];
        if (a.endsAt != 0 && !a.settled) revert AuctionActive();

        a.endsAt = uint64(block.timestamp) + auctionDuration;
        a.settled = false;
        a.highBidder = address(0);
        a.highBid = 0;
        emit AuctionStarted(id, a.endsAt);
    }

    function bid(uint256 id, uint256 amount) external {
        Auction storage a = auctions[id];
        if (a.endsAt == 0 || a.settled || block.timestamp >= a.endsAt) revert AuctionNotActive();
        if (amount < minNextBid(id)) revert BidTooLow();

        _pull(msg.sender, amount);
        if (a.highBidder != address(0)) refunds[a.highBidder] += a.highBid;
        a.highBidder = msg.sender;
        a.highBid = amount;

        if (a.endsAt - block.timestamp < extensionWindow) a.endsAt = uint64(block.timestamp) + extensionWindow;
        emit BidPlaced(id, msg.sender, amount, a.endsAt);
    }

    /// @notice Close the auction: install the winner as manager and send the rent to the LP side.
    function settle(uint256 id) external {
        Auction storage a = auctions[id];
        if (a.endsAt == 0) revert AuctionNotActive();
        if (a.settled) revert AlreadySettled();
        if (block.timestamp < a.endsAt) revert AuctionNotEnded();
        a.settled = true;

        uint64 termEnds;
        if (a.highBidder != address(0)) {
            termEnds = uint64(block.timestamp) + termLength;
            registry.setManager(id, a.highBidder, termEnds);
            _push(rentRecipient[id], a.highBid);
        }
        emit AuctionSettled(id, a.highBidder, a.highBid, termEnds);
    }

    function withdrawRefund() external {
        uint256 amount = refunds[msg.sender];
        refunds[msg.sender] = 0;
        _push(msg.sender, amount);
        emit RefundWithdrawn(msg.sender, amount);
    }

    function minNextBid(uint256 id) public view returns (uint256) {
        Auction storage a = auctions[id];
        if (a.highBidder == address(0)) return reservePrice[id] == 0 ? 1 : reservePrice[id];
        return a.highBid + (a.highBid * minIncrementBps + BPS - 1) / BPS;
    }

    // ---------------------------------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------------------------------

    function _setConfig(uint64 _auctionDuration, uint64 _termLength, uint64 _extensionWindow, uint16 _minIncrementBps)
        internal
    {
        if (_auctionDuration == 0 || _termLength == 0 || _minIncrementBps == 0 || _minIncrementBps > BPS) {
            revert InvalidConfig();
        }
        auctionDuration = _auctionDuration;
        termLength = _termLength;
        extensionWindow = _extensionWindow;
        minIncrementBps = _minIncrementBps;
        emit ConfigSet(_auctionDuration, _termLength, _extensionWindow, _minIncrementBps);
    }

    function _pull(address from, uint256 amount) internal {
        (bool ok, bytes memory data) = address(bidToken).call(
            abi.encodeCall(IERC20Minimal.transferFrom, (from, address(this), amount))
        );
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }

    function _push(address to, uint256 amount) internal {
        if (amount == 0) return;
        (bool ok, bytes memory data) = address(bidToken).call(abi.encodeCall(IERC20Minimal.transfer, (to, amount)));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
