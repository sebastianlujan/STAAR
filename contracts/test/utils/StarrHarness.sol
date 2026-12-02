// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {IRiskReader} from 'interfaces/IRiskReader.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {MockERC20} from 'solmate/src/test/utils/mocks/MockERC20.sol';
import {PoolManagerHarness} from 'test/utils/PoolManagerHarness.sol';
import {MockAggregator} from 'test/utils/mocks/MockAggregator.sol';
import {MockRiskReader} from 'test/utils/mocks/MockRiskReader.sol';

/// @notice The hook and seat singletons on the local PoolManager: a quote token above every basket address, factory
///         baskets funded for the routers, and the hook at its flag address
abstract contract StarrHarness is PoolManagerHarness {
  /// @notice The highest address, so every basket sorts below the quote and is its pool's currency0
  address internal constant _QUOTE = address(type(uint160).max);
  address internal constant _HOOK = address(
    uint160(0x4444 << 144) | Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG
      | Hooks.BEFORE_REMOVE_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
      | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG
  );
  int24 internal constant _SPACING = 60;
  uint40 internal constant _AUCTION = 15 minutes;
  /// @notice The keeper tip per 1-hour window, so the hourly drip of a 100 rent, 4, splits into a tip and a donation
  uint256 internal constant _KEEPER_TIP = 2;

  /// @dev Deploys an 18-decimal quote at `_QUOTE` and funds this contract for the routers
  function _deployQuote() internal returns (Currency _quote) {
    deployCodeTo('MockERC20.sol:MockERC20', abi.encode('Quote', 'QUOTE', uint8(18)), _QUOTE);
    MockERC20(_QUOTE).mint(address(this), type(uint128).max);
    MockERC20(_QUOTE).approve(address(swapRouter), type(uint256).max);
    MockERC20(_QUOTE).approve(address(modifyLiquidityRouter), type(uint256).max);
    _quote = Currency.wrap(_QUOTE);
  }

  /// @dev Deploys the hook at `_HOOK` over the quote with fees of 500 + 500 * notch pips, 1-day terms and the tip
  function _deployHook(address _registry, IRiskReader _reader, uint256 _minRent) internal returns (StarrHook _hook) {
    uint24[12] memory _fees;
    IStarrSeatAuction.Config memory _config;
    _config.auctionDuration = _AUCTION;
    _config.termDuration = 1 days;
    _config.keeperTip = _KEEPER_TIP;
    for (uint24 _n; _n < 12; ++_n) {
      _fees[_n] = 500 + 500 * _n;
      _config.minRent[_n] = _minRent;
    }
    deployCodeTo(
      'StarrHook.sol:StarrHook', abi.encode(manager, _reader, _registry, _QUOTE, _SPACING, _fees, _config), _HOOK
    );
    _hook = StarrHook(_HOOK);
  }

  /// @dev Creates a basket of `_legs` and gives this contract shares approved for the routers
  function _createBasket(
    StarrBasketFactory _factory,
    address[] memory _legs,
    uint256[] memory _units
  ) internal returns (address _basket) {
    _basket = _factory.createBasket('Basket', 'BSKT', _legs, _units, bytes32(_factory.basketCount()), address(0));
    deal(_basket, address(this), type(uint128).max);
    MockERC20(_basket).approve(address(swapRouter), type(uint256).max);
    MockERC20(_basket).approve(address(modifyLiquidityRouter), type(uint256).max);
  }

  /// @dev Creates a basket of one share of a new leg, whose feed in `_reader` answers one quote
  function _createBasket(StarrBasketFactory _factory, MockRiskReader _reader) internal returns (address _basket) {
    address[] memory _legs = new address[](1);
    uint256[] memory _units = new uint256[](1);
    MockAggregator _feed = new MockAggregator(8);
    _feed.setRound(1, 1e8, block.timestamp);
    // Nothing transfers the leg, so the feed's address stands in for its token
    _legs[0] = address(_feed);
    _units[0] = 1e18;
    _reader.setFeed(_legs[0], address(_feed));
    _basket = _createBasket(_factory, _legs, _units);
  }
}
