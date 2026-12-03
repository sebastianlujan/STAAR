// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from 'forge-std/Script.sol';

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {Hooks} from '@uniswap/v4-core/src/libraries/Hooks.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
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
import {IBasket} from 'interfaces/external/IBasket.sol';
import {NavLib} from 'libraries/NavLib.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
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
  uint160 internal constant _HOOK_FLAGS = Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG
    | Hooks.BEFORE_REMOVE_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
    | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;
  uint40 internal constant _AUCTION_DURATION = 15 minutes;
  uint40 internal constant _TERM_DURATION = 1 days;
  /// @notice 0.05 USDG per hourly drip, above the cost of a 370k-gas drip at the chain's 0.02 gwei (7.4e-6 ETH): at
  ///         most 1.2 USDG a day, 12% of the lowest 10 USDG/day rent floor and 0.8% of the highest, 150
  uint256 internal constant _KEEPER_TIP = 0.05e6;
  string internal constant _BASKET_NAME = 'STARR Tech Basket';
  string internal constant _BASKET_SYMBOL = 'TECH';
  /// @notice Robinhood Chain mainnet
  uint256 internal constant _MAINNET = 4663;
  /// @notice Robinhood Chain testnet
  uint256 internal constant _TESTNET = 46_630;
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
  /// @param tokens The basket legs, registered first
  /// @param feeds The leg feeds, same order as `tokens`
  /// @param ddExempt Whether each leg is exempt from distance to default
  /// @param basketUnits The units of each leg in the basket, WAD
  /// @param listedTokens The other registered assets, legs for later baskets
  /// @param listedFeeds Their feeds, same order as `listedTokens`
  /// @param listedDdExempt Whether each listed asset is exempt from distance to default
  /// @param poolManager The v4 PoolManager
  /// @param quote Every basket pool's currency1
  /// @param tickSpacing Every basket pool's tick spacing
  /// @param positionManager The v4 PositionManager, bound to `poolManager`
  /// @param universalRouter The UniversalRouter, bound to `poolManager`
  /// @param quoter The V4Quoter, bound to `poolManager`
  /// @param stateView The StateView, bound to `poolManager`
  /// @param permit2 Permit2, which the PositionManager and the UniversalRouter pull through
  struct DeploymentParams {
    address marketFeed;
    address[] tokens;
    address[] feeds;
    bool[] ddExempt;
    uint256[] basketUnits;
    address[] listedTokens;
    address[] listedFeeds;
    bool[] listedDdExempt;
    address poolManager;
    address quote;
    int24 tickSpacing;
    address positionManager;
    address universalRouter;
    address quoter;
    address stateView;
    address permit2;
  }

  mapping(uint256 _chainId => DeploymentParams _params) internal _deploymentParams;

  /// @notice Fills the Robinhood Chain (4663) parameters, and the same for its fork (466399)
  function setUp() public virtual {
    DeploymentParams storage _p = _deploymentParams[_MAINNET];
    // RHSPY/USD is the only S&P 500 source, so it is the market factor, and the oracle bars a leg from using it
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
    // ETFs and financial firms are exempt from distance to default (ADR 0002)
    _p.ddExempt = [true, false, false];
    // One share of each leg
    _p.basketUnits = [uint256(1e18), 1e18, 1e18];
    // Every other stock token with a Chainlink 24/5 feed, checked on-chain on 2 Dec 2026: 18 decimals, a feed named
    // for the symbol, updated within a day, with history since July. GLD is left out: its only feed is a DEX price.
    // The registry locks, so a new listing needs a new oracle (ADR 0010)
    _list(_p, 0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9, 0x6B22A786bAa607d76728168703a39Ea9C99f2cD0, false); // AAPL
    _list(_p, 0x86923f96303D656E4aa86D9d42D1e57ad2023fdC, 0x943A29E7ae51A4798823ca9eEd2ed533B2A22C72, false); // AMD
    _list(_p, 0x12f190a9F9d7D37a250758b26824B97CE941bF54, 0xD5a1508ceD74c084eBf3cBe853e2C968fB2a651C, false); // AMZN
    _list(_p, 0x47F93d52cBeC7C6D2CfC080e154002370a60dAEA, 0xB4106147E8cce40b7d46124090d373A71b70f87D, false); // ASML
    _list(_p, 0xad25Ac6C84D497db898fa1E8387bf6Af3532a1c4, 0x62Cc8F9b5f56a33c9C8A60c8B92779f523c4E984, false); // BABA
    _list(_p, 0xcBB95BBF36099d34dA091dc6Fa6F49EfA257Cee3, 0x810c12D3a554Bc47fd39597Fe3b3AAC4941F50eF, false); // CLSK
    _list(_p, 0x6330D8C3178a418788dF01a47479c0ce7CCF450b, 0xA3a468A452940B7D6b69991207B508c609a98Ef2, true); // COIN
    _list(_p, 0xdF0992E440dD0be65BD8439b609d6D4366bf1CB5, 0x6652eDf64bA3731C4F2D3ce821A0Fb1f1f6b482a, true); // CRCL
    _list(_p, 0x5f10A1C971B69e47e059e1dC91901B59b3fB49C3, 0xe1b3aABCAFAd1c94708dc1367dcfF8Aa4407487C, false); // CRWV
    _list(_p, 0x941AE714EC6D8130c7B75d67160Ca08f1e7d11Dd, 0x1C6c8cADBe02E19129c39dDB92281cE4c0bf206b, false); // DELL
    _list(_p, 0x7f0aBeF0C07280F82c6a08ead09dEd6BAE2C13Fc, 0xEFdf54610B62A7753Ec30bDc380847c12D32e1D1, true); // EWY
    _list(_p, 0x1b0E319c6A659F002271B69dB8A7df2F911c153E, 0x27C71df6A64fB476468EdF256CF72c038baB5B67, false); // GME
    _list(_p, 0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3, 0xF6f373a037c30F0e5010d854385cA89185AE638b, false); // GOOGL
    _list(_p, 0xc72b96e0E48ecd4DC75E1e45396e26300BC39681, 0x3f390C5C24628Ac7C489515402235FeAD71D1913, false); // INTC
    _list(_p, 0x558378E000D634A36593E338eBacdd6207640EfE, 0x22EfeC4919baf55F360E0EDee4AbEB26DE4971eb, false); // IONQ
    _list(_p, 0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35, 0x7C38C00C30BEe9378381E7B6135d7283356D71b1, false); // META
    _list(_p, 0xe93237C50D904957Cf27E7B1133b510C669c2e74, 0x45C3C877C15E6BA2EBB19eA114Ea508d14C1Af2E, false); // MSFT
    _list(_p, 0xec262a75e413fAfD0dF80480274532C79D42da09, 0x396118bdFB181e6240E74D243F266B061c0edc3D, false); // MSTR
    _list(_p, 0xfF080c8ce2E5feadaCa0Da81314Ae59D232d4afD, 0x425EEFdCf05ed6526C3cE61Af99429A228a6d596, false); // MU
    _list(_p, 0x9D9c6684F596F66a64C030B93A886D51Fd4D7931, 0xE1D87B116Ba0fe898998f1D140339D1fA1E09705, false); // NBIS
    _list(_p, 0xb0992820E760d836549ba69BC7598b4af75dEE03, 0x0e6a64a2B58A6693a531E6c555f3A5d042eEA844, false); // ORCL
    _list(_p, 0x894E1EC2D74FFE5AEF8Dc8A9e84686acCB964F2A, 0x820ABedFF239034956B7A9d2F0a331f9F075eB4c, false); // PLTR
    _list(_p, 0x284358abc07F9359f19f4b5b4aC91901Be2597Ba, 0x2A045cF1C49c61c166C036d2f06FA2D2d984f765, false); // RGTI
    _list(_p, 0x3b14C39E89D60D627b42a1A4CA45b5bb45Fc12e2, 0x045477BF65Aef6f4F2386ad0164579e48381CC74, false); // RKLB
    _list(_p, 0x92FD66527192E3e61d4DDd13322Aa222DE86F9B5, 0xa0DF4ee0fFf975306345875E3548Fcc519577A11, true); // SGOV
    _list(_p, 0x411eFb0E7f985935DAec3D4C3ebaEa0d0AD7D89f, 0x209b73908e92Ae021826eD79609845451Ecba2ce, true); // SLV
    _list(_p, 0xB90A19fF0Af67f7779afF50A882A9CfF42446400, 0xfb133Fa4B7b385802B693a293606682Df47109A3, false); // SNDK
    _list(_p, 0x4a0E65A3EcceC6dBe60AE065F2e7bb85Fae35eEa, 0xB265810950ba6c5C0Ff821c9963014a56fD8Bffb, false); // SPCX
    _list(_p, 0x58FfE4a942d3885bAa22D7520691F611EF09e7AA, 0x874cF94aa8eC88Fd9560094dD065f2fB3E41Fc2F, false); // TSM
    _list(_p, 0xd917B029C761D264c6A312BBbcDA868658eF86a6, 0xA994d3684e8400A6c8078226925779FdeE682DD9, false); // USAR
    _list(_p, 0xa30FA36Db767ad9eD3f7a60fC79526fB4d56D344, 0x75a9c76Ef439e2C7c2E5a34Ab105EcFe3766431c, true); // USO
    _p.poolManager = 0x8366a39CC670B4001A1121B8F6A443A643e40951;
    // USDG; every basket is mined to sort below it
    _p.quote = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    _p.tickSpacing = 60;
    _setPeriphery(_p);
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
    for (uint256 _i; _i < _p.listedTokens.length; ++_i) {
      _d.oracle.setAsset(_p.listedTokens[_i], _p.listedFeeds[_i], _p.listedDdExempt[_i]);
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

  /// @dev Samples every ready day with hints found on the real feeds and returns how many. `STARR_SEED_MAX_DAYS` caps
  ///      one run, since each day searches every registered feed; later runs (the keeper) sample the rest
  function _seed(StarrRiskOracle _oracle, DeploymentParams memory _p) internal returns (uint256 _days) {
    address[] memory _feeds = _hintFeeds(_oracle, _p.marketFeed);
    uint80[] memory _hints = new uint80[](_feeds.length);
    uint256 _max = vm.envOr('STARR_SEED_MAX_DAYS', type(uint256).max);
    while (_days < _max) {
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

  /// @dev The feeds in hint order: the market's, then each registered asset's in registry order
  function _hintFeeds(IRiskSampler _oracle, address _marketFeed) internal view returns (address[] memory _feeds) {
    address[] memory _tokens = _oracle.assets();
    _feeds = new address[](_tokens.length + 1);
    _feeds[0] = _marketFeed;
    for (uint256 _i; _i < _tokens.length; ++_i) {
      _feeds[_i + 1] = _oracle.feedOf(_tokens[_i]);
    }
  }

  /// @dev Uniswap's published 4663 periphery. The CREATE2 deployer put it at the same addresses on 46630, checked
  ///      on-chain on 3 Dec 2026 (`IntegrationTestnetPeriphery`). Their code differs only in the chain id and the cached
  ///      EIP-712 domain separator; the V4Quoter and StateView are byte-identical
  function _setPeriphery(DeploymentParams storage _p) internal {
    _p.positionManager = 0x58daec3116aae6D93017bAAea7749052E8a04fA7;
    _p.universalRouter = 0x8876789976dEcBfCbBbe364623C63652db8C0904;
    _p.quoter = 0x8Dc178eFB8111BB0973Dd9d722ebeFF267c98F94;
    _p.stateView = 0xF3334192D15450CdD385c8B70e03f9A6bD9E673b;
    _p.permit2 = 0x000000000022D473030F116dDEE9F6B43aC78BA3;
  }

  /// @dev Adds an asset that only later baskets use, one line per asset in `setUp`
  function _list(DeploymentParams storage _p, address _token, address _feed, bool _ddExempt) internal {
    _p.listedTokens.push(_token);
    _p.listedFeeds.push(_feed);
    _p.listedDdExempt.push(_ddExempt);
  }

  /// @dev Mined off-chain against the factory's init code hash and its caller-bound salt, so the basket sorts below
  ///      the quote as currency0. The creator is the broadcaster or prank `_deploy` runs under, else this contract
  function _basketSalt(StarrBasketFactory _factory, DeploymentParams memory _p) internal view returns (bytes32) {
    return _basketSalt(_factory, _BASKET_NAME, _BASKET_SYMBOL, _p.tokens, _p.basketUnits, _p.quote);
  }

  /// @dev The same for any basket the caller creates
  function _basketSalt(
    StarrBasketFactory _factory,
    string memory _name,
    string memory _symbol,
    address[] memory _tokens,
    uint256[] memory _units,
    address _quote
  ) internal view returns (bytes32 _salt) {
    (VmSafe.CallerMode _mode, address _creator,) = vm.readCallers();
    if (_mode == VmSafe.CallerMode.None) _creator = address(this);
    bytes32 _hash = _factory.basketInitCodeHash(_name, _symbol, _tokens, _units);
    while (
      vm.computeCreate2Address(keccak256(abi.encode(_creator, address(0), _salt)), _hash, address(_factory)) >= _quote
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

  /// @dev The demo and seed range: ten tick spacings either side of the basket's NAV. On the fork the feeds never move,
  ///      so every run derives the same range. It sums the legs like `NavLib.nav` without its age check, since
  ///      `Demo.freeze()` reads the feeds days past the fork block, when `NavLib.nav` reverts with `StarrHook_InvalidFeed`
  function _range(
    DeploymentParams memory _p,
    IRiskSampler _oracle,
    address _basket
  ) internal view returns (int24 _lower, int24 _upper) {
    (address[] memory _tokens, uint256[] memory _units) = IBasket(_basket).legs();
    uint256 _nav;
    for (uint256 _i; _i < _tokens.length; ++_i) {
      IAggregatorV3 _feed = IAggregatorV3(_oracle.feedOf(_tokens[_i]));
      (, int256 _answer,,,) = _feed.latestRoundData();
      _nav += FixedPointMathLib.mulDiv(_units[_i], SafeCastLib.toUint256(_answer), 10 ** _feed.decimals());
    }
    int24 _tick = TickMath.getTickAtSqrtPrice(NavLib.sqrtPriceX96(_nav, 18, 18, IERC20(_p.quote).decimals()));
    int24 _center = _tick - (_tick % _p.tickSpacing);
    return (_center - 10 * _p.tickSpacing, _center + 10 * _p.tickSpacing);
  }
}
