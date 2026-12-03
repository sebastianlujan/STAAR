# Robinhood Chain testnet

STARR runs on Robinhood Chain testnet (chain id 46630) with **real mainnet prices, mirrored; tokens and USDG are testnet mocks**. The testnet has the Uniswap v4 PoolManager (same address and bytecode as mainnet 4663) and the CREATE2 deployer the hook is mined against, but no Chainlink feeds, USDG or stock tokens.

| Piece | On 46630 |
|---|---|
| v4 PoolManager `0x8366…0951`, CREATE2 deployer `0x4e59…956C` | Real, same as mainnet |
| Market and leg feeds | `MirrorAggregator`, filled by the keeper with real mainnet rounds, ids preserved |
| USDG and the basket's stock tokens | `FaucetToken`: anyone mints, 10,000 USDG or 100 shares per call |
| Oracle, factory, hook, seat auction, basket | Deployed by the normal deploy flow |
| PositionManager, UniversalRouter, V4Quoter, StateView, Permit2 | Real, at the mainnet addresses (`Deploy._setPeriphery`); only the chain id in their code differs |

Deployment needs two phases because the pool opens at the basket's NAV, which needs mirrored rounds: [Testnet.s.sol](../contracts/script/Testnet.s.sol) deploys the stand-ins (phase A), the keeper mirrors 150 days of history, then the same script runs the deploy (phase B).

## Runbook

All commands run from `contracts/` unless noted. Nothing here takes a key on the command line.

1. **Keeper account.** One account deploys and writes the mirrors, so the keeper must sign with it. Create a key, import it into a Foundry keystore named `keeper` (`cast wallet import keeper --interactive`), and give the same key to the keeper service as `KEEPER_PRIVATE_KEY` (see [infra/keeper](../infra/keeper/README.md)).
2. **Fund it** with testnet ETH from the Robinhood Chain testnet faucet. Phase A simulates at about 7.1M gas (0.00014 ETH at 0.02 gwei).
3. **Phase A, stand-ins.** Reads each source feed's decimals and description from mainnet:

   ```sh
   ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com pnpm deploy:testnet:stand-ins
   ```

   It writes `contracts/deployments/46630.json` (the stand-ins phase B reads) and `infra/keeper/deployments/46630.json` (mirrors and market feed, `hook` still zero). Files are written only with `--broadcast`; if the broadcast then fails, rerun phase A.
4. **Mirror the history** (from the repo root): `pnpm --filter @starr/keeper mirror`. Each new mirror backfills `KEEPER_SEED_DAYS` (150) days of real rounds.
5. **Phase B, deploy.** Oracle, assets, lock, factory, basket, mined hook, pool at NAV; then the hook goes into the keeper file:

   ```sh
   pnpm deploy:testnet
   ```

   It prints `export DEMO_HOOK=…` and `export DEMO_BASKET=…`; paste both before the seed and the smoke run. With `--broadcast` it also adds the oracle, factory, hook, seat, basket and pool id to `contracts/deployments/46630.json`, which the gateway's config is built from.
6. **Seed liquidity.** Without it the pool's price is unanchored. The seed mints the legs and 10,000 USDG from the faucets, mints 5 basket shares, and adds a position ten tick spacings either side of NAV through the PositionManager, paid with Permit2. The broadcaster keeps the position:

   ```sh
   pnpm seed:testnet
   ```

7. **Keep it alive** (from the repo root): `pnpm --filter @starr/keeper tick --dry-run`, then `tick`. The first tick samples every ready day of the 150-day window; after that the keeper workflow can run it every 15 minutes.
8. **Smoke run.** Once the grade is live, with the same exports, prove every user flow against the real periphery. The broadcaster mints, quotes, swaps both ways through the UniversalRouter, adds and removes liquidity through the PositionManager and redeems. It funds itself from the faucets. The seat bid is only simulated, and the time-moving `seated()` refuses to run on 46630:

   ```sh
   pnpm smoke:testnet
   ```

9. **Gateway** (from the repo root, with `STARR_UPSTREAM_RPC` in `.env`): `pnpm testnet:gateway` builds `/config.json` from both deployment files and serves the app, `/rpc` and `/config.json` for 46630 on `127.0.0.1:$STARR_PORT`. See [ops/fork](../ops/fork/README.md#testnet-gateway).
10. **Faucet.** Create a fresh relayer account, fund it with gas ETH from the Robinhood Chain testnet faucet, put its key in `.env` as `STARR_FAUCET_KEY` and restart the gateway. `POST /faucet` then mints 2,500 USDG and 2 of each leg to the caller and links the ETH faucet for gas.

Both deploy scripts verify on Blockscout (`explorer.testnet.chain.robinhood.com`). To rehearse everything on a fork of 46630 with synthetic history in place of step 4, including the seed and the smoke run:

```sh
ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com forge test --match-contract IntegrationTestnet -vv
```

The periphery check reads each address on 46630 and is skipped without `ROBINHOOD_TESTNET_RPC_URL`:

```sh
forge test --match-contract IntegrationTestnetPeriphery -vv
```

## Limits

- One key writes every price: the data is real, but only as trusted as that key. Testnet only.
- The testnet PositionManager and UniversalRouter sit at the mainnet addresses, but their WETH9 has no code, so native ETH flows that wrap through it fail on 46630.
