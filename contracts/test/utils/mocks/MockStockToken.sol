// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @notice Stock token mock with settable pause flags and broken flag reads
contract MockStockToken {
  enum Mode {
    Normal,
    Revert,
    Garbage,
    Burn
  }

  bool internal _paused;
  bool internal _oraclePaused;
  Mode public mode;

  function setPaused(bool _value) external {
    _paused = _value;
  }

  function setOraclePaused(bool _value) external {
    _oraclePaused = _value;
  }

  function setMode(Mode _mode) external {
    mode = _mode;
  }

  function paused() external view returns (bool) {
    return _flag(_paused);
  }

  function oraclePaused() external view returns (bool) {
    return _flag(_oraclePaused);
  }

  /// @dev Reverts, answers with a single byte, or burns all gas, depending on the mode
  function _flag(bool _value) internal view returns (bool) {
    Mode _mode = mode;
    if (_mode == Mode.Revert) revert('broken');
    if (_mode == Mode.Garbage) {
      assembly {
        mstore(0, 1)
        return(31, 1)
      }
    }
    // shortcut: an infinite loop stands in for any gas burner
    while (_mode == Mode.Burn) {}
    return _value;
  }
}
