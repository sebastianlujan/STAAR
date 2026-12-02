# Robinhood Chain mainnet deploy

Going live on Robinhood Chain mainnet (chain id 4663) is one command once the deployer is funded. [Live.s.sol](../contracts/script/Live.s.sol) runs the normal deploy (oracle, assets, lock, factory, mined hook, basket, pool at NAV), samples the oldest ready days of the seed window with verified round hints, and pokes the basket. It logs the oracle, factory, hook, seat auction, basket, pool id, days sampled, notch and frozen flag.

**The broadcast waits for the maintainer.** Only dry runs have been run.

## Runbook

All commands run from `contracts/`. Nothing here takes a key on the command line.

1. **Deployer account.** Import the deployer key into a Foundry keystore named `deployer`: `cast wallet import deployer --interactive`. It becomes the oracle owner and locks the registry during the run, so no admin survives the deploy.
2. **Dry run** (no key, no broadcast). It forks 4663 at the latest block and prints the addresses it would deploy and forge's gas estimate:

   ```sh
   ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com pnpm deploy:live:dry
   ```

3. **Fund the deployer** with ETH on 4663: 0.02 ETH covers the run and the catch-up below with a wide margin (see [Cost](#cost-and-duration)).
4. **Deploy and verify** on Blockscout:

   ```sh
   ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com STARR_VERIFIER_URL=<blockscout api> pnpm deploy:live
   ```

   Addresses depend on the deployer's nonce, so they match the dry run only if the deployer sends nothing in between. Forge saves them under `broadcast/Live.s.sol/4663/`.
5. **Catch up the seed window.** The run samples only `STARR_SEED_MAX_DAYS` days (default 5), so the basket stays frozen (swaps and bids halt, LP exits work) until every ready day is sampled. Repeat the keeper with the printed hook until it logs fewer days than the cap; the drip in that last run pokes the grade unfrozen. At the measured pace that is about 21 runs of 10 to 12 minutes:

   ```sh
   STARR_HOOK=0x... STARR_SEED_MAX_DAYS=5 pnpm keeper --rpc-url "$ROBINHOOD_RPC" --account deployer
   ```

6. **Point the hourly keeper at it**: the crontab line in [Keeper.s.sol](../contracts/script/Keeper.s.sol) with `STARR_HOOK` set to the hook, on any funded account. The service in `infra/keeper` serves the testnet only. A grade goes stale 25 hours after its last poke (73 over a weekend).

## Cost and duration

Measured with dry runs on 2 Dec 2026 over the public RPC, at forge's 0.04 gwei estimate:

| Run | Wall time | Estimated gas | ETH |
|---|---|---|---|
| Deploy and poke, no seeding | 43 s | 20.8M | 0.00083 |
| Deploy, 5 days, poke (the default) | 704 s | 32.3M | 0.0013 |
| Deploy, full window, poke | failed after 567 s on pruned state | ~270M (extrapolated) | ~0.011 |

The gas is cheap; the time is not. Every sampled day searches round hints on all 36 registered feeds (the market and 35 assets), each a chain of `getRoundData` reads that forge fetches one RPC call at a time: about 250 s for the first day, which gallops from each feed's first round, and about 100 s for each day after. The 150-day window has about 107 weekdays, roughly three hours in one run. That run outlives the public RPC's ~10-minute state window, and its broadcast would land hours after the pool's NAV price was read, while the hook admits the initial price only within 1% of NAV. Hence the cap: `STARR_SEED_MAX_DAYS` bounds the days one forge run samples, in the deploy and in the keeper (both use `Deploy._seed`); unset, a run samples every ready day as before.

## RPC and explorer

- `https://rpc.mainnet.chain.robinhood.com` works for runs of about 10 minutes and may throttle forge after a long run (an HTTP 403 challenge for a few minutes); `https://rpc.chain.robinhood.com` fails TLS. The publicnode and drpc endpoints serve too little history. An archive RPC (Alchemy, QuickNode) lifts the window and is likely faster.
- `STARR_VERIFIER_URL` is a required placeholder because the 4663 Blockscout API is unconfirmed. The public chain registry lists `https://robinhoodchain.blockscout.com` for 4663, so the expected value is `https://robinhoodchain.blockscout.com/api/`, but scripted requests to it get a Cloudflare challenge instead of JSON, and `explorer.chain.robinhood.com` and `explorer.mainnet.chain.robinhood.com` fail the TLS handshake. Confirm the API answers JSON (`curl -s '<url>?module=block&action=eth_block_number'`) before broadcasting. If verification fails, the contracts are deployed anyway and `forge verify-contract` can verify them later.
