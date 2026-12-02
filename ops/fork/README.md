# Fork server

One Node process (built-ins only) that lets reviewers use STARR on the local anvil fork with their own wallet: it serves the frontend, forwards wallet-safe JSON-RPC to anvil, funds test accounts and publishes the deployment config.

## Run

```sh
anvil --fork-url <robinhood-chain-rpc> --chain-id 466399   # binds 127.0.0.1:8545
cp ops/fork/config.example.json ops/fork/config.json       # then fill in the deployed addresses
node ops/fork/serve.mjs
cloudflared tunnel --url http://127.0.0.1:8095             # the only public path
```

| Env | Default | Meaning |
| --- | --- | --- |
| `STARR_PORT` | `8095` | Port on 127.0.0.1 |
| `STARR_ANVIL` | `http://127.0.0.1:8545` | anvil JSON-RPC URL |
| `STARR_WEB_ROOT` | `web/grade-card` | Static files, relative to the repo root or absolute |
| `STARR_CONFIG` | `ops/fork/config.json` | Deployment config (gitignored) |

## Routes

- `GET /...` static files from `STARR_WEB_ROOT`. Paths and symlinks that resolve outside it get 404.
- `POST /rpc` JSON-RPC, single or batch (at most 50, body at most 64 KB), with CORS so wallet extensions can call it. Each request is rebuilt from `jsonrpc`, `id`, `method` and `params`; methods off the allowlist in `policy.mjs` get `-32601` and never reach anvil.
- `POST /faucet` with `{ "address": "0x..." }` sends 0.05 ETH, 2,500 USDG and 2 of each leg token from the `faucet` account. Answers `{ "hashes": [...] }`, 400 on a bad address, 429 after one grant per address or three per client IP in 24 hours, 503 without a config.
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
