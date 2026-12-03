// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {console} from 'forge-std/Script.sol';
import {VmSafe} from 'forge-std/Vm.sol';

import {FaucetToken} from 'contracts/testnet/FaucetToken.sol';
import {MirrorAggregator} from 'contracts/testnet/MirrorAggregator.sol';
import {IStarrRiskOracle} from 'interfaces/IStarrRiskOracle.sol';
import {Deploy} from 'script/Deploy.sol';

/// @notice STARR on Robinhood Chain testnet (46630), which has the v4 PoolManager but no Chainlink, USDG or stock
/// tokens. Real mainnet prices are mirrored; the tokens and USDG are faucet mocks. Runbook: docs/testnet.md.
/// Phase A, `standIns()`: for every feed of the mainnet deploy (the market and each leg) a MirrorAggregator with the
/// source's decimals and description, read from mainnet through the `robinhood` RPC, the broadcaster as its writer;
/// a FaucetToken per leg with the source's symbol and decimals, and a 6-decimal faucet USDG. Writes them to
/// `deployments/46630.json` and the keeper's deployment file, whose `mirror` command then copies the rounds.
/// Phase B, `run()`: the mainnet deploy with those stand-ins swapped in, then the hook goes into the keeper's file.
/// Files are written only when broadcasting, so a dry run leaves the repo untouched
contract Testnet is Deploy {
  /// @notice Robinhood Chain testnet
  uint256 internal constant _TESTNET = 46_630;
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
  function run() external override {
    if (block.chainid != _TESTNET) revert Deploy_UnsupportedChain(block.chainid);
    DeploymentParams memory _p = _deploymentParams[_TESTNET];
    if (_p.poolManager == address(0)) revert Deploy_UnsupportedChain(block.chainid);
    (IStarrRiskOracle.Params memory _oracleParams, uint24[12] memory _fees, uint256[12] memory _minRent) = _loadParams();

    vm.startBroadcast();
    Deployment memory _d = _deploy(_p, _oracleParams, _fees, _seatConfig(_minRent));
    vm.stopBroadcast();

    console.log('hook', address(_d.hook));
    console.log('basket', address(_d.basket));
    if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
      vm.writeJson(string.concat('"', vm.toString(address(_d.hook)), '"'), _KEEPER_PATH, '.hook');
    }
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
