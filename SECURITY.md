# Security

## Status

STARR is unaudited hackathon software. It is proven on a local Foundry fork of Robinhood Chain mainnet and has not been deployed with real funds. There is no bug bounty and no private vulnerability reporting channel yet. Do not use it with real funds.

## Trust model

- **StarrRiskOracle.** The deployer registers the basket's assets and calls `lock()` before the pool goes live; after that no admin function works (`test_Deploy_LeavesNoWorkingAdmin`). Prices come only from Chainlink feeds. Anyone can call `sample()` with round hints, which the contract verifies, and `poke()`.
- **StarrHook.** No owner and no upgrade path. The fee for each grade is immutable, and the hook is bound to one pool at initialization.
- **StarrSeatAuction.** No owner. The manager fee is capped at 5 bps and paid as ERC-6909 claims, so the manager's code never runs during a swap.

## Invariants

- A frozen grade, or a grade not refreshed within 25 hours (73 hours over the weekend), halts swaps. Liquidity callbacks are never hooked, so LPs can always exit.
- The hook never holds tokens or claims, and its swap delta nets to zero in the same callback.
- The manager fee never exceeds 5 bps and rounds toward the swapper.
- Rent donated to LPs never exceeds rent paid by the winning bidder.

## Known limitations

- A just-in-time LP can capture the share of rent and escrowed fees released by one `drip()`. Anyone can call `drip()`, and calling it often shrinks that share.
- If the grade freezes during an auction, rival bids revert while `settle()` still seats the current leader.
- A run of selective pokes can shorten the hysteresis delay; the stale-grade rule limits how long a grade can go unrefreshed.
- Anyone can call `initialize` on the bound pool key before the deploy script does. Swaps stay frozen until the first `poke`, and the pool has no liquidity yet.
- A feed that returns a non-positive answer, reverts, or skips a proxy phase stops sampling. With the registry locked there is no recovery: redeploy.
- Fees and minimum rents are placeholders until calibrated. USDG is assumed to be a plain ERC20 with no fee on transfer.
- On Robinhood Chain `block.number` counts parent-chain blocks. STARR uses timestamps only.

## Reviews

- The Uniswap v4 security foundations checklist (uniswap-ai).
- An AI-assisted audit with Pashov's solidity-auditor (v4.1). Its findings and fixes are tracked in issues #64 and #73.

Neither is a professional audit.
