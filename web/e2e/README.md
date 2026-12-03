# End-to-end tests

`pnpm --filter @starr/web test:e2e` runs the demo suite (`phone` and `desktop` projects) against seeded demo data. CI runs nothing else.

## Fork project

`e2e/fork/` runs the real wallet flows against a running fork server (`ops/fork/README.md`):

```sh
STARR_E2E_FORK_ORIGIN=http://127.0.0.1:8095 pnpm --filter @starr/web test:e2e:fork
```

- The `fork` project exists only when `STARR_E2E_FORK_ORIGIN` is set; the demo projects are left out of that run.
- The app is built with `STARR_FORK_ORIGIN` set to that origin and served on a free port.
- Each run generates a fresh private key and funds it once with `POST /faucet`. The faucet grants each address once and each client IP three times per 24 hours, so a machine gets three runs a day. To rerun with an account you funded earlier, export its key as `STARR_E2E_KEY`; never commit one.
- An injected EIP-1193 provider (`wallet.ts`) answers the account and chain methods, signs in the Node process with viem's local account and broadcasts `eth_sendRawTransaction`, since the fork's `/rpc` denies `eth_sendTransaction`. Other requests go to the app's `/rpc`.
- Specs run in file order on one account: Earn deposits TECH that the trade spec bought. Addresses come from `/config.json`, and every spec checks its effect with `/rpc` reads.
- Curate is read-only: the shared fork's seat stays free for reviewers, so the suite never bids.
- Create a basket sends its three steps (create, initialize the pool at NAV, poke the grade) and leaves a new basket on the fork each run, under a fresh `E2E…` symbol. A revert names the step that failed, such as an initialize refused on a stale feed.
