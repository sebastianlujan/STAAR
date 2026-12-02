// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IFaucetToken} from 'interfaces/IFaucetToken.sol';
import {IStockToken} from 'interfaces/external/IStockToken.sol';
import {ERC20} from 'solady/tokens/ERC20.sol';

/// @title FaucetToken
/// @notice Stands in for USDG and the stock tokens on a testnet that has neither: anyone mints a capped amount per call
/// @dev Testnet only, worthless by design. Never paused, so the oracle's freeze check reads it like a live stock token
contract FaucetToken is ERC20, IFaucetToken {
  /// @inheritdoc IFaucetToken
  uint256 public immutable MINT_CAP;
  /// @notice The token decimals
  uint8 internal immutable _DECIMALS;
  /// @notice The token name
  string internal _name;
  /// @notice The token symbol
  string internal _symbol;

  /// @notice Sets the metadata and the per-call cap once
  /// @param _tokenName The token name
  /// @param _tokenSymbol The token symbol
  /// @param _tokenDecimals The token decimals, as the token it stands in for
  /// @param _mintCap The most one `mint` call can mint
  constructor(string memory _tokenName, string memory _tokenSymbol, uint8 _tokenDecimals, uint256 _mintCap) {
    _name = _tokenName;
    _symbol = _tokenSymbol;
    _DECIMALS = _tokenDecimals;
    MINT_CAP = _mintCap;
  }

  /// @inheritdoc IFaucetToken
  function mint(address _to, uint256 _amount) external {
    if (_amount > MINT_CAP) revert FaucetToken_AboveCap(_amount, MINT_CAP);
    _mint(_to, _amount);
  }

  /// @inheritdoc IStockToken
  function paused() external pure returns (bool _paused) {
    return false;
  }

  /// @inheritdoc IStockToken
  function oraclePaused() external pure returns (bool _paused) {
    return false;
  }

  /// @inheritdoc IStockToken
  function uiMultiplier() external pure returns (uint256 _multiplier) {
    return 1e18;
  }

  /// @inheritdoc ERC20
  function name() public view override returns (string memory _tokenName) {
    return _name;
  }

  /// @inheritdoc ERC20
  function symbol() public view override returns (string memory _tokenSymbol) {
    return _symbol;
  }

  /// @inheritdoc ERC20
  function decimals() public view override returns (uint8 _tokenDecimals) {
    return _DECIMALS;
  }
}
