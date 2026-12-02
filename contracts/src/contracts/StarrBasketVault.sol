// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IStarrBasketVault} from 'interfaces/IStarrBasketVault.sol';
import {IBasket} from 'interfaces/external/IBasket.sol';
import {ERC20} from 'solady/tokens/ERC20.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {LibString} from 'solady/utils/LibString.sol';
import {ReentrancyGuardTransient} from 'solady/utils/ReentrancyGuardTransient.sol';
import {SafeTransferLib} from 'solady/utils/SafeTransferLib.sol';

/// @title StarrBasketVault
/// @notice An ERC-20 basket backed in kind: each share is a fixed number of units of every leg token
/// @dev No owner, nothing upgradeable. A share is fixed units, never derived from supply or balances, and each
///      operation rounds against its caller (mint up, redeem down), so rounding cannot compound and no minimum size
///      is needed. Legs are plain ERC-20s, no fees or rebasing. Keeps solady's infinite Permit2 allowance for the app
contract StarrBasketVault is ERC20, ReentrancyGuardTransient, IStarrBasketVault {
  /// @notice The token name, as a solady small string
  bytes32 internal immutable _NAME;
  /// @notice The token symbol, as a solady small string
  bytes32 internal immutable _SYMBOL;
  /// @notice The leg tokens
  address[] internal _tokens;
  /// @notice The units of each leg per 1e18 shares
  uint256[] internal _units;

  /// @inheritdoc IStarrBasketVault
  mapping(address _token => mapping(address _account => uint256 _amount)) public owed;

  /// @notice Sets the name, symbol and legs once
  /// @param _name The token name, at most 32 bytes
  /// @param _symbol The token symbol, at most 32 bytes
  /// @param _legTokens The leg tokens, non-zero and distinct
  /// @param _legUnits The units of each leg per 1e18 shares, non-zero
  constructor(string memory _name, string memory _symbol, address[] memory _legTokens, uint256[] memory _legUnits) {
    if (_legTokens.length == 0 || _legTokens.length != _legUnits.length) revert StarrBasketVault_InvalidLegs();
    for (uint256 _i; _i < _legTokens.length; ++_i) {
      if (_legTokens[_i] == address(0) || _legUnits[_i] == 0) revert StarrBasketVault_InvalidLegs();
      for (uint256 _j; _j < _i; ++_j) {
        if (_legTokens[_j] == _legTokens[_i]) revert StarrBasketVault_InvalidLegs();
      }
    }
    _NAME = LibString.toSmallString(_name);
    _SYMBOL = LibString.toSmallString(_symbol);
    _tokens = _legTokens;
    _units = _legUnits;
  }

  /// @inheritdoc IStarrBasketVault
  function mint(uint256 _shares, address _receiver) external nonReentrant returns (uint256[] memory _amounts) {
    if (_shares == 0) revert StarrBasketVault_ZeroShares();
    (address[] memory _legTokens, uint256[] memory _legUnits) = (_tokens, _units);
    _amounts = new uint256[](_legTokens.length);
    for (uint256 _i; _i < _legTokens.length; ++_i) {
      _amounts[_i] = FixedPointMathLib.mulDivUp(_shares, _legUnits[_i], 1e18);
      SafeTransferLib.safeTransferFrom(_legTokens[_i], msg.sender, address(this), _amounts[_i]);
    }
    _mint(_receiver, _shares);
    emit Minted(msg.sender, _receiver, _shares, _amounts);
  }

  /// @inheritdoc IStarrBasketVault
  function redeem(uint256 _shares, address _receiver) external nonReentrant returns (uint256[] memory _amounts) {
    if (_shares == 0) revert StarrBasketVault_ZeroShares();
    _burn(msg.sender, _shares);
    (address[] memory _legTokens, uint256[] memory _legUnits) = (_tokens, _units);
    _amounts = new uint256[](_legTokens.length);
    for (uint256 _i; _i < _legTokens.length; ++_i) {
      uint256 _amount = FixedPointMathLib.mulDiv(_shares, _legUnits[_i], 1e18);
      _amounts[_i] = _amount;
      if (_amount == 0 || _trySafeTransfer(_legTokens[_i], _receiver, _amount)) continue;
      owed[_legTokens[_i]][_receiver] += _amount;
      emit LegOwed(_legTokens[_i], _receiver, _amount);
    }
    emit Redeemed(msg.sender, _receiver, _shares, _amounts);
  }

  /// @inheritdoc IStarrBasketVault
  function claim(address _token, address _to) external nonReentrant returns (uint256 _amount) {
    _amount = owed[_token][msg.sender];
    if (_amount == 0) return 0;
    owed[_token][msg.sender] = 0;
    emit Claimed(_token, msg.sender, _to, _amount);

    SafeTransferLib.safeTransfer(_token, _to, _amount);
  }

  /// @inheritdoc IBasket
  /// @dev Units are per 1e18 shares. Never reverts and always returns every leg
  function legs() external view returns (address[] memory _legTokens, uint256[] memory _legUnits) {
    return (_tokens, _units);
  }

  /// @inheritdoc ERC20
  function name() public view override returns (string memory _tokenName) {
    _tokenName = LibString.fromSmallString(_NAME);
  }

  /// @inheritdoc ERC20
  function symbol() public view override returns (string memory _tokenSymbol) {
    _tokenSymbol = LibString.fromSmallString(_SYMBOL);
  }

  /// @notice Sends `_amount` of `_token` to `_to`, returning false instead of reverting
  /// @dev Accepts what `SafeTransferLib` accepts: a call that returns true, or returns nothing from a contract
  /// @param _token The token
  /// @param _to The recipient
  /// @param _amount The amount
  /// @return _success Whether the transfer succeeded
  function _trySafeTransfer(address _token, address _to, uint256 _amount) internal returns (bool _success) {
    (bool _ok, bytes memory _data) = _token.call(abi.encodeWithSignature('transfer(address,uint256)', _to, _amount));
    _success =
      _ok && (_data.length == 0 ? _token.code.length != 0 : _data.length >= 32 && abi.decode(_data, (uint256)) == 1);
  }
}
