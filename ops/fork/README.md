# Fork server

One Node process (built-ins only) that lets reviewers use STARR on the local anvil fork with their own wallet: it serves the frontend, forwards wallet-safe JSON-RPC to anvil, funds test accounts and publishes the deployment config.

## Run

```sh
pnpm fork:up                                    # anvil, deployment, smoke run, config.json and server
cloudflared tunnel --url http://127.0.0.1:8095  # the only public path
```

Settings come from `.env` at the repo root (copy `.env.example`). Set `STARR_FORK_URL` to an archive RPC so the fork stays readable for hours; empty falls back to the keyless drpc endpoint.

`ops/fork/up.mjs` needs Node, anvil and forge, and runs from any directory:

1. Stops the anvil and server that its last run on the same anvil port started (pids in `ops/fork/.run/`, checked against their command lines), and refuses a port that anything else holds.
2. Starts anvil from `STARR_FORK_URL` with chain id 466399 and `--block-time 5 --mixed-mining`, so `latest` keeps a current timestamp while transactions confirm at once. Retried up to 3 times.
3. Clears the EIP-7702 delegation code that anvil accounts #0 (deployer) and #9 (faucet) carry on 4663.
4. Runs `Demo.demo()` with `DEMO_BID=false`, so the seat is free for reviewers, then the smoke run below. The demo launches the five baskets below, each pool initialized at NAV with liquidity and a free seat, and registers only their 19 legs (20 feeds with the market's), since seeding all 35 feeds takes over 15 minutes on the archive RPC; set `DEMO_FULL_REGISTRY=true` for the full registry the deploy uses. Each script run is retried up to 3 times: the archive RPC sometimes routes a read to a pruned upstream, and forge sends nothing until a run's simulation passes.
5. Writes `STARR_CONFIG` from `config.example.json` and the deployment: one `baskets[]` entry per basket the demo printed (symbol, name, vault, hook, seat, pool id), and every basket's legs as `tokens.legs`, reading USDG, names and symbols on chain.
6. Starts `serve.mjs` and checks through it that `/config.json` is the new file, `/rpc` answers chain id `0x71ddf` and a fresh address holds 0 USDG.

The demo baskets, defined in `Demo.setUp()`. Units are round amounts per share for a NAV of about 100 to 1,000 USDG at the feed prices of 2 Dec 2026 (Tech keeps the deploy's one share of each leg):

| Symbol | Name | Legs, units per share | NAV, USDG |
| --- | --- | --- | --- |
| TECH | STARR Tech Basket | QQQ 1, NVDA 1, TSLA 1 | ~1,234 |
| MEGA | STARR Megacaps Basket | AAPL, MSFT, AMZN, GOOGL, META 0.4 each | ~808 |
| CHIPS | STARR Chips Basket | NVDA, AMD, TSM, ASML, MU 0.2 each | ~599 |
| BALLAST | STARR Ballast Basket | SGOV 2, SLV 5 | ~403 |
| MOONSHOT | STARR Moonshots Basket | IONQ, RGTI, RKLB, MSTR, COIN 1 each | ~287 |

Only TECH gets the demo swap and the `DEMO_*` exports the demo and smoke runs use. It prints a summary of the addresses. A failed step exits non-zero with the end of its log; logs are in `ops/fork/.run/`, and rerunning is the retry. The tunnel keeps working across rebuilds because the server comes back on the same port.

| Env | Default | Meaning |
| --- | --- | --- |
| `STARR_FORK_URL` | `https://robinhood.drpc.org` | Archive RPC to fork; keyless and flaky at times |
| `STARR_ANVIL_PORT` | `8545` | anvil port on 127.0.0.1 |
| `STARR_PORT` | `8095` | Server port on 127.0.0.1 |
| `STARR_ANVIL` | `http://127.0.0.1:8545` | anvil JSON-RPC URL for `serve.mjs` run alone; `fork:up` sets it |
| `STARR_WEB_ROOT` | `web/grade-card` | Static files, relative to the repo root or absolute |
| `STARR_CONFIG` | `ops/fork/config.json` | Deployment config `fork:up` writes and the server reads (gitignored) |
| `SMOKE_FULL` | unset | `true` adds the smoke steps that move time; private forks only |

`https://rpc.mainnet.chain.robinhood.com` also works as `STARR_FORK_URL`, but it prunes state after about 10 minutes: use it only for a private run that finishes fast, never for the fork reviewers use.

## Smoke run

`contracts/script/Smoke.s.sol` proves every user flow against the deployed Uniswap periphery, from a fresh account that signs its own transactions:

- Mints shares; each leg pulls `ceil(shares * units / 1e18)`.
- Adds liquidity through the PositionManager, paying with Permit2.
- Quotes USDG to BASKET and back with the V4Quoter and swaps through the UniversalRouter with Permit2: each output equals its quote, and LPs earn `feeByNotch(notch)` on the input.
- Burns the position, redeems (never more than the mint pulled) and bids the rent floor.

`smoke()` never moves time. Its bid is simulated, not sent, so the shared fork's seat stays free; it needs an idle seat. To rerun it against a running fork, from `contracts/` with the demo's `DEMO_BASKET` and `DEMO_HOOK` (in `config.json`): `pnpm smoke:fork`.

With `SMOKE_FULL=true`, the bid is sent; then `seated()` ends the auction, settles, swaps seated through the router and claims the fee (LPs earn nothing; the claims are `abs(unspecified delta) * feeByNotch(notch) / 1e6`), and `rent()` drips 12 hours into the term, paying out the rent accrued since the seated swap, about half of it. Forge sends a run's transactions after the run ends, so each time move takes its own run. Use private ports and config so the public stack is untouched:

```sh
STARR_ANVIL_PORT=8602 STARR_PORT=8603 STARR_CONFIG=/tmp/starr-private.json SMOKE_FULL=true pnpm fork:up
```

## Daily rebuild

Fork feeds are static, so grades freeze 25 hours after the last market-feed update (73 hours from Saturday to Monday). Rebuild on weekdays after the US close, around 21:30 UTC. Each rebuild is a new fork: balances, positions and faucet limits reset, and addresses can change, so the app reads them from `/config.json`.

Nothing is installed for you. A crontab line, retried because the archive RPC is flaky (cron uses the machine's local time, so shift `21` off UTC hosts; put anvil, forge, node and pnpm on `PATH`):

```sh
30 21 * * 1-5  cd /path/to/STAAR && mkdir -p ops/fork/.run && for i in 1 2 3; do pnpm fork:up && break; sleep 60; done >> ops/fork/.run/cron.log 2>&1
```

## Routes

- `GET /...` static files from `STARR_WEB_ROOT`. Paths and symlinks that resolve outside it get 404.
- `POST /rpc` JSON-RPC, single or batch (at most 50, body at most 64 KB), with CORS so wallet extensions can call it. Each request is rebuilt from `jsonrpc`, `id`, `method` and `params`; methods off the allowlist in `policy.mjs` get `-32601` and never reach anvil.
- `POST /faucet` with `{ "address": "0x..." }` sends 0.05 ETH, 2,500 USDG and 2 of each leg token in `tokens.legs` (the legs of every basket) from the `faucet` account. Answers `{ "hashes": [...] }`, 400 on a bad address, 429 after one grant per address or three per client IP in 24 hours, 503 without a config.
- `GET /config.json` the config file as is: chain id, RPC path, faucet, tokens, periphery, oracle, factory and baskets (503 when missing). Zero addresses in the example are placeholders; the faucet refuses them.

## Security model

The public URL reaches only this server. Anvil and the server bind 127.0.0.1; cloudflared is the only public path. The fork holds no real funds.

Allowed: reads, plus what a wallet needs to sign locally and broadcast (`eth_sendRawTransaction`, `eth_estimateGas`, fee and nonce reads, receipts and transactions by hash). Denied:

- `eth_sendTransaction`, `eth_accounts`, `eth_sign*`, `personal_*`: anvil holds unlocked dev keys (and impersonated accounts), so these would let anyone spend from them.
- `anvil_*`, `evm_*`, `hardhat_*`: they rewrite balances, code, storage and time, or mine and revert the chain for everyone.
- `debug_*`, `trace_*`: expensive replays that can stall the node.
- `txpool_*`: reveals other users' pending transactions; wallets do not need it.
- `eth_getLogs`: unbounded range scans against the fork upstream.

The faucet never exposes signing. It builds fixed transfers itself and sends them one at a time with a local `eth_sendTransaction` straight to anvil, never through `/rpc`. The `faucet` account must be one anvil can sign for (a dev account, or one the operator impersonates) and must hold the tokens. Rate limits key on the `cf-connecting-ip` header that Cloudflare sets, falling back to the socket address; they live in memory and reset on restart.

## Testnet gateway

The same `serve.mjs` with `STARR_MODE=testnet` is the gateway for Robinhood Chain testnet (46630): the same routes and static web root, with a keyed upstream RPC in place of anvil. Fork mode is unchanged when `STARR_MODE` is unset.

```sh
pnpm testnet:gateway   # builds the config, then serves on 127.0.0.1:$STARR_PORT
```

`ops/fork/testnet-config.mjs` builds the config from `contracts/deployments/46630.json` (phase A's stand-ins plus the stack phase B deployed), `infra/keeper/deployments/46630.json` (leg symbols, checked against the feeds and the hook) and the periphery in `config.example.json`, which 46630 shares with 4663. It refuses files that are incomplete or disagree. The `*.example.json` files next to them are the test fixtures. The server reads the result as is, like the fork's config.

| Env | Default | Meaning |
| --- | --- | --- |
| `STARR_MODE` | unset | `testnet` turns on the gateway |
| `STARR_UPSTREAM_RPC` | none, required | 46630 JSON-RPC URL, for example Alchemy's; it carries the key, so it is never logged |
| `STARR_MAX_LOG_RANGE` | `5000` | Most blocks one `eth_getLogs` may span |
| `STARR_CONFIG` | `ops/fork/.run/config-46630.json` | Built config, gitignored |
| `STARR_FAUCET_KEY` | unset | Relayer private key, `0x` plus 64 hex; without it `/faucet` answers 503 |
| `STARR_FAUCET_STATE` | `ops/fork/.run/faucet-46630.json` | Faucet rate limits, kept across restarts (gitignored) |

`STARR_PORT` and `STARR_WEB_ROOT` work as above; set another port when the fork runs on the same machine.

Security model: the allowlist above applies unchanged, and the upstream key stays in the server's environment. `eth_getLogs` is the one addition: it passes only for a `blockHash` or hex `fromBlock` and `toBlock` at most `STARR_MAX_LOG_RANGE` blocks apart, so tags such as `latest` and `earliest`, and open ranges, get `-32602` before reaching the upstream. The server binds 127.0.0.1; put a tunnel or reverse proxy in front of it.

`POST /faucet` with `{ "address": "0x..." }` calls `FaucetToken.mint` from the relayer for 2,500 USDG and 2 of each leg in `tokens.legs`, well under the tokens' caps (10,000 USDG and 100 per leg per call). It answers `{ "hashes": [...], "gasFaucet": "https://faucet.testnet.chain.robinhood.com" }`: gas ETH comes from Robinhood's faucet, not this one. It answers 400 on a bad address, 429 after one grant per address or three per client IP in 24 hours (`cf-connecting-ip` first, as on the fork), and 503 without `STARR_FAUCET_KEY` or a config.

Faucet security model: the relayer key comes only from `STARR_FAUCET_KEY`, signs locally with the keeper's viem, and is never logged or sent anywhere; a malformed key stops the start. Use a fresh account that holds only gas ETH: `FaucetToken.mint` is public, so the key's only power is spending that gas. Grants are written to `STARR_FAUCET_STATE` before any mint is sent, so a restart or crash never resets a limit; the file holds addresses and client IPs for 24 hours.
