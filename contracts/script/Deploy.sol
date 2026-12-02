// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from 'forge-std/Script.sol';

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {Currency} from '@uniswap/v4-core/src/types/Currency.sol';
import {HookMiner} from '@uniswap/v4-hooks-public/src/utils/HookMiner.sol';
import {StarrBasketFactory} from 'contracts/StarrBasketFactory.sol';
import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {StarrRiskOracle} from 'contracts/StarrRiskOracle.sol';
import {VmSafe} from 'forge-std/Vm.sol';
import {IERC20} from 'forge-std/interfaces/IERC20.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IStarrSeatAuction} from 'interfaces/IStarrSeatAuction.sol';
import {IAggregatorV3} from 'interfaces/external/IAggregatorV3.sol';
import {NavLib} from 'libraries/NavLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';
import {RoundHints} from 'test/utils/RoundHints.sol';

/// @notice Deploys the oracle, the basket factory and the fee hook, then launches the Tech basket's pool at its NAV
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
  /// @notice 0.05 USDG per hourly drip, above the cost of a 370k-gas drip at the chain's 0.02 gwei (7.4e-6 ETH): at
  ///         most 1.2 USDG a day, 12% of the lowest 10 USDG/day rent floor and 0.8% of the highest, 150
  uint256 internal constant _KEEPER_TIP = 0.05e6;
  string internal constant _BASKET_NAME = 'STARR Tech Basket';
  string internal constant _BASKET_SYMBOL = 'TECH';
  /// @notice Robinhood Chain mainnet
  uint256 internal constant _MAINNET = 4663;
  /// @notice The reviewers' anvil fork of mainnet, a separate id so its transactions cannot replay on mainnet
  uint256 internal constant _FORK = 466_399;

  /// @notice The deployed stack
  /// @param oracle The risk oracle, owned by the caller and locked
  /// @param factory The basket factory, the hook's registry
  /// @param hook The hook of every basket pool, which deploys the seat auction
  /// @param basket The Tech basket, its pool initialized at NAV
  struct Deployment {
    StarrRiskOracle oracle;
    StarrBasketFactory factory;
    StarrHook hook;
    StarrBasketVault basket;
  }

  /// @notice Per-chain deployment inputs
  /// @param marketFeed The market factor feed
  /// @param tokens The basket legs
  /// @param feeds The leg feeds, same order as `tokens`
  /// @param ddExempt Whether each leg is exempt from distance to default
  /// @param basketUnits The units of each leg in the basket, WAD
  /// @param poolManager The v4 PoolManager
  /// @param quote Every basket pool's currency1
  /// @param tickSpacing Every basket pool's tick spacing
  struct DeploymentParams {
    address marketFeed;
    address[] tokens;
    address[] feeds;
    bool[] ddExempt;
    uint256[] basketUnits;
    address poolManager;
    address quote;
    int24 tickSpacing;
  }

  mapping(uint256 _chainId => DeploymentParams _params) internal _deploymentParams;

  /// @notice Fills the Robinhood Chain (4663) parameters, and the same for its fork (466399)
  function setUp() public virtual {
    DeploymentParams storage _p = _deploymentParams[_MAINNET];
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
    // USDG; every basket is mined to sort below it
    _p.quote = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    _p.tickSpacing = 60;
    _deploymentParams[_FORK] = _p;
  }

  /// @notice Deploys the full stack from the broadcaster
  function run() external virtual {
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

  /// @dev The auction and term durations and the keeper tip are fixed; only the bid floors come from the sim
  function _seatConfig(uint256[12] memory _minRent) internal pure returns (IStarrSeatAuction.Config memory) {
    return IStarrSeatAuction.Config(_AUCTION_DURATION, _TERM_DURATION, _minRent, _KEEPER_TIP);
  }

  /// @dev Owner is the caller so it can register assets before locking
  function _deploy(
    DeploymentParams memory _p,
    IStarrRiskOracle.Params memory _oracleParams,
    uint24[12] memory _fees,
    IStarrSeatAuction.Config memory _seat
  ) internal returns (Deployment memory _d) {
    {
      (, address _owner,) = vm.readCallers();
      _d.oracle = new StarrRiskOracle(_owner, _p.marketFeed, _oracleParams);
    }
    for (uint256 _i; _i < _p.tokens.length; ++_i) {
      _d.oracle.setAsset(_p.tokens[_i], _p.feeds[_i], _p.ddExempt[_i]);
    }
    // The registry is frozen before the pool goes live
    _d.oracle.lock();
    _d.factory = new StarrBasketFactory(_d.oracle, _p.quote);

    bytes memory _args = abi.encode(_p.poolManager, _d.oracle, _d.factory, _p.quote, _p.tickSpacing, _fees, _seat);
    (address _hookAddress, bytes32 _salt) =
      HookMiner.find(_create2Deployer(), _HOOK_FLAGS, type(StarrHook).creationCode, _args);
    _d.hook = new StarrHook{salt: _salt}(
      IPoolManager(_p.poolManager), _d.oracle, _d.factory, Currency.wrap(_p.quote), _p.tickSpacing, _fees, _seat
    );
    assert(address(_d.hook) == _hookAddress);

    _d.basket = StarrBasketVault(
      _d.factory
        .createBasket(_BASKET_NAME, _BASKET_SYMBOL, _p.tokens, _p.basketUnits, _basketSalt(_d.factory, _p), address(0))
    );
    IPoolManager(_p.poolManager)
      .initialize(_d.hook.poolKeyOf(address(_d.basket)), _navSqrtPrice(_d.oracle, address(_d.basket), _p.quote));
  }

  /// @dev Samples every ready day with hints found on the real feeds and returns how many
  function _seed(StarrRiskOracle _oracle, DeploymentParams memory _p) internal returns (uint256 _days) {
    address[] memory _feeds = new address[](_p.feeds.length + 1);
    _feeds[0] = _p.marketFeed;
    for (uint256 _i; _i < _p.feeds.length; ++_i) {
      _feeds[_i + 1] = _p.feeds[_i];
    }
    uint80[] memory _hints = new uint80[](_feeds.length);
    while (true) {
      uint256 _time;
      try _oracle.nextDay() returns (uint40 _day) {
        _time = _oracle.gridTime(_day);
      } catch {
        return _days;
      }
      for (uint256 _i; _i < _feeds.length; ++_i) {
        _hints[_i] = RoundHints.find(IAggregatorV3(_feeds[_i]), _time, _hints[_i]);
      }
      _oracle.sample(_hints);
      ++_days;
    }
  }

  /// @dev Mined off-chain against the factory's init code hash and its caller-bound salt, so the basket sorts below
  ///      the quote as currency0. The creator is the broadcaster or prank `_deploy` runs under, else this contract
  function _basketSalt(StarrBasketFactory _factory, DeploymentParams memory _p) internal returns (bytes32 _salt) {
    (VmSafe.CallerMode _mode, address _creator,) = vm.readCallers();
    if (_mode == VmSafe.CallerMode.None) _creator = address(this);
    bytes32 _hash = _factory.basketInitCodeHash(_BASKET_NAME, _BASKET_SYMBOL, _p.tokens, _p.basketUnits);
    while (
      vm.computeCreate2Address(keccak256(abi.encode(_creator, address(0), _salt)), _hash, address(_factory)) >= _p.quote
    ) {
      _salt = bytes32(uint256(_salt) + 1);
    }
  }

  /// @dev The pool price at the basket's NAV, the price the hook admits within 1% at initialization
  function _navSqrtPrice(IRiskSampler _oracle, address _basket, address _quote) internal view returns (uint160) {
    return NavLib.sqrtPriceX96(NavLib.nav(_basket, _oracle), 18, 18, IERC20(_quote).decimals());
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
