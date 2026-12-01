// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from 'forge-std/Script.sol';

import {IHooks} from '@uniswap/v4-core/src/interfaces/IHooks.sol';
import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {LPFeeLibrary} from '@uniswap/v4-core/src/libraries/LPFeeLibrary.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {HookMiner} from '@uniswap/v4-hooks-public/src/utils/HookMiner.sol';
import {FixedBasket} from 'contracts/FixedBasket.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';

/// @notice Deploys the oracle, the demo basket and the fee hook, then initializes the hook's pool
contract Deploy is Script {
  /// @notice The `feeByNotch` array must have one entry per notch
  error Deploy_InvalidFeeCount();
  /// @notice The `auction.minRent` array must have one entry per notch
  error Deploy_InvalidMinRentCount();
  /// @notice No deployment parameters exist for this chain
  error Deploy_UnsupportedChain(uint256 _chainId);

  /// @notice Where the sim writes its calibrated parameters, relative to the project root (not under it, so no leading slash)
  string internal constant _PARAMS_PATH = '../sim/out/params.json';
  address internal constant _CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
  uint160 internal constant _HOOK_FLAGS =
    Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;
  uint40 internal constant _AUCTION_DURATION = 15 minutes;
  uint40 internal constant _TERM_DURATION = 1 days;

  /// @notice Per-chain deployment inputs
  /// @param marketFeed The market factor feed
  /// @param tokens The basket legs
  /// @param feeds The leg feeds, same order as `tokens`
  /// @param ddExempt Whether each leg is exempt from distance to default
  /// @param basketUnits The units of each leg in the basket, WAD
  /// @param poolManager The v4 PoolManager
  /// @param currency0 The pool's currency0
  /// @param currency1 The pool's currency1
  /// @param tickSpacing The pool's tick spacing
  struct DeploymentParams {
    address marketFeed;
    address[] tokens;
    address[] feeds;
    bool[] ddExempt;
    uint256[] basketUnits;
    address poolManager;
    address currency0;
    address currency1;
    int24 tickSpacing;
  }

  mapping(uint256 _chainId => DeploymentParams _params) internal _deploymentParams;

  /// @notice Fills the Robinhood Chain (4663) parameters
  function setUp() public virtual {
    DeploymentParams storage _p = _deploymentParams[4663];
    // RHSPY/USD is the only S&P 500 source, so it is the market factor
    _p.marketFeed = 0x319724394D3A0e3669269846abE664Cd621f9f6A;
    // Tech basket (QQQ, NVDA, TSLA) graded against SPY; its legs use the 24/5 feeds
    _p.tokens = [
      0xD5f3879160bc7c32ebb4dC785F8a4F505888de68,
      0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC,
      0x322F0929c4625eD5bAd873c95208D54E1c003b2d
    ];
    _p.feeds = [
      0x80901d846d5D7B030F26B480776EE3b29374C2ae,
      0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15,
      0x4A1166a659A55625345e9515b32adECea5547C38
    ];
    _p.ddExempt = [false, false, false];
    // One share of each leg
    _p.basketUnits = [uint256(1e18), 1e18, 1e18];
    _p.poolManager = 0x8366a39CC670B4001A1121B8F6A443A643e40951;
    // SPY/USDG, SPY sorts first
    _p.currency0 = 0x117cc2133c37B721F49dE2A7a74833232B3B4C0C;
    _p.currency1 = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    _p.tickSpacing = 60;
  }

  /// @notice Deploys the full stack from the broadcaster
  function run() external {
    DeploymentParams memory _p = _deploymentParams[block.chainid];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();

    vm.startBroadcast();
    _deploy(_p, _oracleParams, _fees, _seatConfig(_minRent));
    vm.stopBroadcast();
  }

  /// @dev The deployer the hook address is mined against; tests override it because `new{salt}` deploys from the caller
  function _create2Deployer() internal view virtual returns (address) {
    return _CREATE2_DEPLOYER;
  }

  /// @dev The auction and term durations are fixed; only the bid floors come from the sim
  function _seatConfig(uint256[12] memory _minRent) internal pure returns (IStarrSeatAuction.Config memory) {
    return IStarrSeatAuction.Config(_AUCTION_DURATION, _TERM_DURATION, _minRent);
  }

  /// @dev Owner is the caller so it can register assets before locking
  function _deploy(
    DeploymentParams memory _p,
    IStarrRiskOracle.Params memory _oracleParams,
    uint24[12] memory _fees,
    IStarrSeatAuction.Config memory _seat
  ) internal returns (StarrRiskOracle _oracle, FixedBasket _basket, StarrHook _hook) {
    // Scoped so the hook deployment below stays within the stack limit
    {
      (, address _owner,) = vm.readCallers();
      _oracle = new StarrRiskOracle(_owner, _p.marketFeed, _oracleParams);
    }
    for (uint256 _i; _i < _p.tokens.length; ++_i) {
      _oracle.setAsset(_p.tokens[_i], _p.feeds[_i], _p.ddExempt[_i]);
    }
    // The registry is frozen before the pool goes live
    _oracle.lock();
    _basket = new FixedBasket(_p.tokens, _p.basketUnits);

    bytes memory _args =
      abi.encode(_p.poolManager, _oracle, address(_basket), _p.currency0, _p.currency1, _p.tickSpacing, _fees, _seat);
    (address _hookAddress, bytes32 _salt) =
      HookMiner.find(_create2Deployer(), _HOOK_FLAGS, type(StarrHook).creationCode, _args);
    _hook = new StarrHook{salt: _salt}(
      IPoolManager(_p.poolManager),
      _oracle,
      address(_basket),
      Currency.wrap(_p.currency0),
      Currency.wrap(_p.currency1),
      _p.tickSpacing,
      _fees,
      _seat
    );
    assert(address(_hook) == _hookAddress);

    IPoolManager(_p.poolManager)
      .initialize(
        PoolKey(
          Currency.wrap(_p.currency0),
          Currency.wrap(_p.currency1),
          LPFeeLibrary.DYNAMIC_FEE_FLAG,
          _p.tickSpacing,
          IHooks(address(_hook))
        ),
        _initialSqrtPrice(_p)
      );
  }

  /// @dev Starting price is the market feed's latest answer, treating currency1 as one USD
  function _initialSqrtPrice(DeploymentParams memory _p) internal view returns (uint160) {
    IAggregatorV3 _feed = IAggregatorV3(_p.marketFeed);
    (, int256 _answer,,,) = _feed.latestRoundData();
    return
      _sqrtPriceX96(
        uint256(_answer), _feed.decimals(), IERC20(_p.currency0).decimals(), IERC20(_p.currency1).decimals()
      );
  }

  /// @dev sqrt(answer * 10^dec1 / 10^(feedDec + dec0)) * 2^96, with the 2^192 scaling inside a 512-bit mulDiv
  function _sqrtPriceX96(
    uint256 _answer,
    uint8 _feedDecimals,
    uint8 _decimals0,
    uint8 _decimals1
  ) internal pure returns (uint160) {
    uint256 _ratioX192 = FixedPointMathLib.fullMulDiv(
      _answer * 10 ** _decimals1, 1 << 192, 10 ** (uint256(_feedDecimals) + _decimals0)
    );
    return SafeCastLib.toUint160(FixedPointMathLib.sqrt(_ratioX192));
  }

  /// @dev Reads the sim's calibrated parameters if the file exists, else the placeholder defaults
  function _loadParams() internal view returns (IStarrRiskOracle.Params memory, uint24[12] memory, uint256[12] memory) {
    return _loadParams(_PARAMS_PATH);
  }

  /// @dev `minRent` is in USDG units (6 decimals), 10 to 120 USDG by default
  function _loadParams(string memory _path)
    internal
    view
    returns (IStarrRiskOracle.Params memory _o, uint24[12] memory _fees, uint256[12] memory _minRent)
  {
    uint256[] memory _defaultFees = new uint256[](12);
    for (uint256 _n; _n < 12; ++_n) {
      _defaultFees[_n] = 500 + 500 * _n;
      _minRent[_n] = 10e6 * (_n + 1);
    }
    _o = IStarrRiskOracle.Params(0.97e18, 432_000, 150, 4e18, 1.5e18);
    uint256[] memory _feeArray = _defaultFees;

    // Foundry rejects a read permission whose directory does not exist yet, so a revert here means no file
    bool _found;
    try vm.exists(_path) returns (bool _exists) {
      _found = _exists;
    } catch {}

    if (_found) {
      string memory _json = vm.readFile(_path);
      if (vm.keyExistsJson(_json, '.oracle.lambda')) _o.lambda = vm.parseJsonUint(_json, '.oracle.lambda');
      if (vm.keyExistsJson(_json, '.oracle.hysteresis')) {
        _o.hysteresis = SafeCastLib.toUint40(vm.parseJsonUint(_json, '.oracle.hysteresis'));
      }
      if (vm.keyExistsJson(_json, '.oracle.seedDays')) {
        _o.seedDays = SafeCastLib.toUint40(vm.parseJsonUint(_json, '.oracle.seedDays'));
      }
      if (vm.keyExistsJson(_json, '.oracle.ddSafe')) _o.ddSafe = vm.parseJsonInt(_json, '.oracle.ddSafe');
      if (vm.keyExistsJson(_json, '.oracle.ddDistress')) _o.ddDistress = vm.parseJsonInt(_json, '.oracle.ddDistress');
      if (vm.keyExistsJson(_json, '.hook.feeByNotch')) _feeArray = vm.parseJsonUintArray(_json, '.hook.feeByNotch');
      if (vm.keyExistsJson(_json, '.auction.minRent')) {
        uint256[] memory _rents = vm.parseJsonUintArray(_json, '.auction.minRent');
        if (_rents.length != 12) revert Deploy_InvalidMinRentCount();
        for (uint256 _n; _n < 12; ++_n) {
          _minRent[_n] = _rents[_n];
        }
      }
    }

    if (_feeArray.length != 12) revert Deploy_InvalidFeeCount();
    for (uint256 _n; _n < 12; ++_n) {
      _fees[_n] = SafeCastLib.toUint24(_feeArray[_n]);
    }
  }
}
