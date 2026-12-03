// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Script.sol';
import {VmSafe} from 'forge-std/Vm.sol';

import {IERC20} from 'forge-std/interfaces/IERC20.sol';

import {IPoolManager} from '@uniswap/v4-core/src/interfaces/IPoolManager.sol';
import {StateLibrary} from '@uniswap/v4-core/src/libraries/StateLibrary.sol';
import {TickMath} from '@uniswap/v4-core/src/libraries/TickMath.sol';
import {PoolId} from '@uniswap/v4-core/src/types/PoolId.sol';
import {PoolKey} from '@uniswap/v4-core/src/types/PoolKey.sol';
import {Actions} from '@uniswap/v4-periphery/src/libraries/Actions.sol';
import {LiquidityAmounts} from '@uniswap/v4-periphery/src/libraries/LiquidityAmounts.sol';
import {StarrBasketVault} from 'contracts/StarrBasketVault.sol';
import {StarrHook} from 'contracts/StarrHook.sol';
import {FaucetToken} from 'contracts/testnet/FaucetToken.sol';
import {MirrorAggregator} from 'contracts/testnet/MirrorAggregator.sol';
import {IFaucetToken} from 'interfaces/IFaucetToken.sol';
import {IRiskSampler} from 'interfaces/IRiskSampler.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {IPermit2} from 'interfaces/external/IPermit2.sol';
import {IPositionManager} from 'interfaces/external/IPositionManager.sol';
import {Deploy} from 'script/Deploy.sol';
import {FixedPointMathLib} from 'solady/utils/FixedPointMathLib.sol';
import {SafeCastLib} from 'solady/utils/SafeCastLib.sol';

/// @notice STARR on Robinhood Chain testnet (46630), which has the v4 PoolManager but no Chainlink, USDG or stock
/// tokens. Real mainnet prices are mirrored; the tokens and USDG are faucet mocks. Runbook: docs/testnet.md.
/// Phase A, `standIns()`: for every feed of the mainnet deploy (the market and each leg) a MirrorAggregator with the
/// source's decimals and description, read from mainnet through the `robinhood` RPC, the broadcaster as its writer;
/// a FaucetToken per leg with the source's symbol and decimals, and a 6-decimal faucet USDG. Writes them to
/// `deployments/46630.json` and the keeper's deployment file, whose `mirror` command then copies the rounds.
/// Phase B, `run()`: the mainnet deploy with those stand-ins swapped in, then the hook goes into the keeper's file.
/// Seed, `seed()`: faucet legs and USDG, basket shares, and a position around NAV through the PositionManager.
/// Files are written only when broadcasting, so a dry run leaves the repo untouched
contract Testnet is Deploy {
  /// @notice Phase A's output, read back by `setUp`, relative to the project root
  string internal constant _STAND_INS_PATH = 'deployments/46630.json';
  /// @notice The keeper's deployment file, schema `{chainId, hook, marketFeed, mirrors}`
  string internal constant _KEEPER_PATH = '../infra/keeper/deployments/46630.json';
  /// @notice The keeper catalog key of the mainnet market feed, RHSPY/USD; legs map to `robinhood:<symbol>`
  string internal constant _MARKET_SOURCE = 'robinhood:SPY';
  /// @notice The most faucet USDG one call mints: a seat bid at the top rent floor and some liquidity
  uint256 internal constant _USDG_CAP = 10_000e6;
  /// @notice The most shares of a leg one call mints
  uint256 internal constant _LEG_CAP = 100e18;
  /// @notice Basket shares the seed mints: about 5,500 USDG of TECH, so one faucet call of USDG covers the other side
  uint256 internal constant _SEED_SHARES = 5e18;

  /// @notice Adds the 46630 parameters once phase A has written its stand-ins: the mainnet ones with the market feed,
  /// the leg feeds, the legs and the quote replaced
  function setUp() public virtual override {
    super.setUp();
    // The periphery is known before phase A; the PoolManager stays unset until then, so `run()` still refuses
    _setPeriphery(_deploymentParams[_TESTNET]);
    // Foundry rejects a read permission whose directory does not exist yet, so a revert here means no file
    bool _found;
    try vm.exists(_STAND_INS_PATH) returns (bool _exists) {
      _found = _exists;
    } catch {}
    if (!_found) return;

    string memory _json = vm.readFile(_STAND_INS_PATH);
    _deploymentParams[_TESTNET] = _deploymentParams[_MAINNET];
    DeploymentParams storage _p = _deploymentParams[_TESTNET];
    _p.marketFeed = vm.parseJsonAddress(_json, '.marketFeed');
    _p.tokens = vm.parseJsonAddressArray(_json, '.tokens');
    _p.feeds = vm.parseJsonAddressArray(_json, '.feeds');
    _p.quote = vm.parseJsonAddress(_json, '.quote');
    // The mainnet registry's other assets have no code on the testnet; only the basket's stand-ins are registered
    delete _p.listedTokens;
    delete _p.listedFeeds;
    delete _p.listedDdExempt;
  }

  /// @notice Phase A: deploys the mirrors and the faucet tokens from the broadcaster, the mirrors' writer
  function standIns() external {
    if (block.chainid != _TESTNET) revert Deploy_UnsupportedChain(block.chainid);
    vm.startBroadcast();
    (, address _writer,) = vm.readCallers();
    (DeploymentParams memory _p, string[] memory _sources) = _standIns(_writer);
    vm.stopBroadcast();

    string memory _standIns = 'standIns';
    vm.serializeAddress(_standIns, 'marketFeed', _p.marketFeed);
    vm.serializeAddress(_standIns, 'feeds', _p.feeds);
    vm.serializeAddress(_standIns, 'tokens', _p.tokens);
    _standIns = vm.serializeAddress(_standIns, 'quote', _p.quote);

    string memory _mirrors;
    for (uint256 _i; _i < _sources.length; ++_i) {
      address _mirror = _i == 0 ? _p.marketFeed : _p.feeds[_i - 1];
      _mirrors = string.concat(
        _mirrors, _i == 0 ? '' : ',', '{"source":"', _sources[_i], '","mirror":"', vm.toString(_mirror), '"}'
      );
    }
    // The hook is unknown until phase B, which fills it in
    string memory _keeper = string.concat(
      '{"chainId":46630,"hook":"',
      vm.toString(address(0)),
      '","marketFeed":"',
      vm.toString(_p.marketFeed),
      '","mirrors":[',
      _mirrors,
      ']}'
    );
    console.log(_standIns);
    console.log(_keeper);
    if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
      // writeJson creates no directory: without the keeper's, the run fails before writing or sending anything
      vm.writeJson(_keeper, _KEEPER_PATH);
      vm.createDir('deployments', true);
      vm.writeJson(_standIns, _STAND_INS_PATH);
    }
  }

  /// @notice Phase B: deploys the stack on the stand-ins once the keeper has mirrored the feeds' history
  function run() external virtual override {
    if (block.chainid != _TESTNET) revert Deploy_UnsupportedChain(block.chainid);
    DeploymentParams memory _p = _deploymentParams[_TESTNET];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();

    vm.startBroadcast();
    Deployment memory _d = _deploy(_p, _oracleParams, _fees, _seatConfig(_minRent));
    vm.stopBroadcast();

    console.log(string.concat('export DEMO_HOOK=', vm.toString(address(_d.hook))));
    console.log(string.concat('export DEMO_BASKET=', vm.toString(address(_d.basket))));
    if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
      vm.writeJson(string.concat('"', vm.toString(address(_d.hook)), '"'), _KEEPER_PATH, '.hook');
      _writeDeployment(_p, _d);
    }
  }

  /// @dev Rewrites phase A's file with the deployed stack, which the testnet gateway's `/config.json` is built from
  function _writeDeployment(DeploymentParams memory _p, Deployment memory _d) internal {
    string memory _out = 'deployment';
    vm.serializeAddress(_out, 'marketFeed', _p.marketFeed);
    vm.serializeAddress(_out, 'feeds', _p.feeds);
    vm.serializeAddress(_out, 'tokens', _p.tokens);
    vm.serializeAddress(_out, 'quote', _p.quote);
    vm.serializeAddress(_out, 'oracle', address(_d.oracle));
    vm.serializeAddress(_out, 'factory', address(_d.factory));
    vm.serializeAddress(_out, 'hook', address(_d.hook));
    vm.serializeAddress(_out, 'seat', address(_d.hook.SEATS()));
    vm.serializeAddress(_out, 'basket', address(_d.basket));
    vm.serializeString(_out, 'name', _BASKET_NAME);
    vm.serializeString(_out, 'symbol', _BASKET_SYMBOL);
    _out = vm.serializeBytes32(_out, 'poolId', PoolId.unwrap(_d.hook.poolKeyOf(address(_d.basket)).toId()));
    vm.writeJson(_out, _STAND_INS_PATH);
  }

  /// @notice After phase B, with its `DEMO_HOOK` and `DEMO_BASKET` exports: seeds the basket's pool from the
  /// broadcaster, who keeps the position
  function seed() external {
    if (block.chainid != _TESTNET) revert Deploy_UnsupportedChain(block.chainid);
    DeploymentParams memory _p = _deploymentParams[_TESTNET];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    vm.startBroadcast();
    (, address _sender,) = vm.readCallers();
    (uint256 _tokenId, uint128 _liquidity) =
      _seedLiquidity(_p, StarrHook(vm.envAddress('DEMO_HOOK')), vm.envAddress('DEMO_BASKET'), _sender);
    vm.stopBroadcast();
    console.log('seed: position token id / liquidity', _tokenId, _liquidity);
  }

  /// @dev Mints the legs and USDG from their faucets to the caller, `_owner`, and `_SEED_SHARES` from the legs, then a
  ///      position over `_range` through the PositionManager, paying with Permit2; `_owner` receives it. The caller is
  ///      the broadcaster in `seed()`
  function _seedLiquidity(
    DeploymentParams memory _p,
    StarrHook _hook,
    address _basket,
    address _owner
  ) internal returns (uint256 _tokenId, uint128 _liquidity) {
    _mintSeed(_basket, _p.quote, _owner);
    PoolKey memory _key = _hook.poolKeyOf(_basket);
    (int24 _lower, int24 _upper) = _range(_p, IRiskSampler(address(_hook.RISK_READER())), _basket);
    (uint160 _sqrtPrice,,,) = StateLibrary.getSlot0(IPoolManager(_p.poolManager), _key.toId());
    _liquidity = LiquidityAmounts.getLiquidityForAmounts(
      _sqrtPrice,
      TickMath.getSqrtPriceAtTick(_lower),
      TickMath.getSqrtPriceAtTick(_upper),
      SafeCastLib.toUint128(_SEED_SHARES),
      SafeCastLib.toUint128(_USDG_CAP)
    );
    bytes[] memory _params = new bytes[](2);
    _params[0] = abi.encode(_key, _lower, _upper, uint256(_liquidity), _SEED_SHARES, _USDG_CAP, _owner, '');
    _params[1] = abi.encode(_key.currency0, _key.currency1);
    uint48 _deadline = SafeCastLib.toUint48(block.timestamp + 1 hours);
    // The basket and the faucet USDG are Solady tokens that give Permit2 an infinite allowance, so neither approves it
    IPermit2(_p.permit2).approve(_basket, _p.positionManager, SafeCastLib.toUint160(_SEED_SHARES), _deadline);
    IPermit2(_p.permit2).approve(_p.quote, _p.positionManager, SafeCastLib.toUint160(_USDG_CAP), _deadline);
    _tokenId = IPositionManager(_p.positionManager).nextTokenId();
    IPositionManager(_p.positionManager)
      .modifyLiquidities(
        abi.encode(abi.encodePacked(uint8(Actions.MINT_POSITION), uint8(Actions.SETTLE_PAIR)), _params), _deadline
      );
  }

  /// @dev The seed's funds: the legs of `_SEED_SHARES` and one faucet call of USDG, then the shares from the legs
  function _mintSeed(address _basket, address _quote, address _owner) internal {
    (address[] memory _legs, uint256[] memory _units) = StarrBasketVault(_basket).legs();
    for (uint256 _i; _i < _legs.length; ++_i) {
      uint256 _need = FixedPointMathLib.mulDivUp(_SEED_SHARES, _units[_i], 1e18);
      IFaucetToken(_legs[_i]).mint(_owner, _need);
      IERC20(_legs[_i]).approve(_basket, _need);
    }
    StarrBasketVault(_basket).mint(_SEED_SHARES, _owner);
    IFaucetToken(_quote).mint(_owner, _USDG_CAP);
  }

  /// @dev The mainnet parameters with a mirror for each feed and a faucet token for each leg and the quote, and the
  ///      keeper catalog key of each mirror's source, market first
  function _standIns(address _writer) internal returns (DeploymentParams memory _p, string[] memory _sources) {
    _p = _deploymentParams[_MAINNET];
    _p.listedTokens = new address[](0);
    _p.listedFeeds = new address[](0);
    _p.listedDdExempt = new bool[](0);
    _sources = new string[](_p.tokens.length + 1);
    _sources[0] = _MARKET_SOURCE;
    _p.marketFeed = _mirror(_writer, _p.marketFeed);
    for (uint256 _i; _i < _p.tokens.length; ++_i) {
      string memory _symbol = abi.decode(_mainnetCall(_p.tokens[_i], 'symbol()'), (string));
      uint8 _decimals = abi.decode(_mainnetCall(_p.tokens[_i], 'decimals()'), (uint8));
      _sources[_i + 1] = string.concat('robinhood:', _symbol);
      _p.feeds[_i] = _mirror(_writer, _p.feeds[_i]);
      _p.tokens[_i] = address(new FaucetToken(string.concat(_symbol, ' (STARR testnet)'), _symbol, _decimals, _LEG_CAP));
    }
    _p.quote = address(new FaucetToken('USDG (STARR testnet)', 'USDG', 6, _USDG_CAP));
  }

  /// @dev A mirror of a mainnet feed, with the source's decimals and description
  function _mirror(address _writer, address _source) internal returns (address) {
    return address(
      new MirrorAggregator(
        _writer,
        abi.decode(_mainnetCall(_source, 'decimals()'), (uint8)),
        abi.decode(_mainnetCall(_source, 'description()'), (string))
      )
    );
  }

  /// @dev A mainnet read through the `robinhood` RPC alias, without leaving the testnet fork
  function _mainnetCall(address _to, string memory _signature) internal returns (bytes memory) {
    return vm.rpc(
      'robinhood',
      'eth_call',
      string.concat(
        '[{"to":"', vm.toString(_to), '","data":"', vm.toString(abi.encodeWithSignature(_signature)), '"},"latest"]'
      )
    );
  }
}
