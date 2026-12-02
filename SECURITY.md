# Security

## Status

STARR is unaudited hackathon software. It is proven on a local Foundry fork of Robinhood Chain mainnet and has not been deployed with real funds. There is no bug bounty and no private vulnerability reporting channel yet. Do not use it with real funds.

## Trust model

Once the deploy script locks the oracle, no contract has a working admin function, a setter or an upgrade path.

- **StarrRiskOracle.** The deployer registers the assets and calls `lock()`; after that no admin function works (`test_Deploy_LeavesNoWorkingAdmin`). Prices come only from Chainlink feeds. Anyone can call `sample()` with round hints, which the contract verifies, and `poke()`.
- **StarrBasketFactory.** Anyone can create a basket token from legs registered in the oracle. The constructor reverts unless the oracle is locked. The CREATE2 salt binds the caller and the predecessor, so a front-runner cannot take a pending basket's address or its predecessor link, and `creatorOf` names who made that link.
- **StarrBasketVault.** Each basket share is a fixed number of units of every leg, minted against the legs (rounded up) and redeemed for them (rounded down). A leg that cannot be sent on redeem is owed instead, and the account it is owed to can `claim(token, to)` it to any address.
- **StarrHook.** One hook for every basket pool, keyed by the basket. It charges each swap the fee of the basket's risk notch and halts swaps while the grade is frozen. A pool opens only at the basket's NAV, within 1%, read from positive feeds no older than the oracle's freeze limit.
- **StarrSeatAuction.** One auction for every basket, deployed by the hook and keyed by the basket. The winner of an English auction holds the basket's fee rights for a term; its rent sits in escrow and a permissionless `drip()` donates it to in-range LPs, less a keeper tip.

## Fee rights

- **Unseated:** LPs earn the notch fee as the LP fee. The fees and rent floors are calibrated by the LVR study in `sim/`: 100 to 1,500 pips, and 10 to 150 USDG per 1-day term.
- **Seated:** the LP fee is 0, and `afterSwap` charges the notch fee on the unspecified side and mints it to the seat holder as ERC-6909 claims, which it withdraws with `claimFees`. The holder's code never runs during a swap. LPs earn the rent instead.
- **Keeper tip:** each drip pays its caller 0.05 USDG per hour since the last drip, at most one hour, out of the rent it moves. The seat constructor requires a term's tips, `keeperTip * termDuration / 1 hours`, to stay below the lowest rent floor, so every rent leaves LPs a share (deployed: 1.2 USDG a day against 10 USDG).

## Invariants

- A frozen grade, or a grade not refreshed within 25 hours (73 hours from Saturday to Monday), halts swaps and bids. Liquidity callbacks are never hooked, so LPs can always exit.
- The hook never holds tokens or claims, and its swap delta nets to zero in the same callback.
- The seated fee never exceeds `|unspecified amount| * fee / 1e6` and rounds toward the swapper.
- Rent donated to LPs plus tips paid to keepers never exceeds the rent paid by winning bidders, and the seat's escrow covers every refund, open bid and unpaid rent.
- A basket's vault always holds at least the fixed units of every outstanding share plus every owed leg.

## Known limitations

- **Rent capture (M-1, [#209](https://github.com/sebastianlujan/STAAR/issues/209), open).** Each `drip()` pays whoever is in range at that moment. A just-in-time LP can add a narrow position, drip and remove it, and a seat holder can move the price into a range only it holds, since its own swaps are fee-free. Either takes almost all of each hour's rent, so during a term LPs earn an LP fee of 0 and little rent, and the rent floor stops binding for a manager. No principal is at risk.
- **The seat holder trades fee-free (I-1).** During a term its swaps pay an LP fee of 0, and the hook fee is minted back to it, so it can arbitrage LPs with no fee band. Bidding is expected to price this in.
- **Seated fee rounding (I-2).** On exact-output swaps the hook charges `in * f`, where an LP fee would cost `in * f / (1 - f)`, and it rounds down. At the deployed 100 to 1,500 pips the gap is negligible, at most about `f^2` of volume.
- **Short freezes (I-4).** Anyone can `poke()` during a brief freeze condition, such as a late feed update, and the stored freeze halts swaps and bids until the next poke. Rivals can re-poke once it clears, and the hourly keeper re-pokes through `drip()`. If the grade freezes during an auction, rival bids revert while `settle()` still seats the current leader.
- **Permit2 allowance (I-7).** Basket shares give Permit2 an infinite allowance by default (solady), so any Permit2 signature, including a phished one, can move shares without a prior `approve`. `approve(PERMIT2, amount)` with a finite amount reverts.
- **An empty pool's price is not anchored.** Anyone can initialize a basket's pool, but only at NAV, and swaps stay frozen until the first `poke`. Until liquidity is added, a swap can move the pool's price anywhere at no cost, so LPs must compare the pool price with NAV before adding liquidity; the app shows both.
- A run of selective pokes can shorten the hysteresis delay; the stale-grade rule limits how long a grade can go unrefreshed.
- A feed that returns a non-positive answer, reverts, or skips a proxy phase stops sampling. With the registry locked there is no recovery: redeploy.
- Legs are assumed to have 18 decimals, like every stock token on Robinhood Chain. USDG is assumed to be a plain ERC20 with no fee on transfer; an issuer freeze of the seat or the PoolManager would lock their balances.
- On Robinhood Chain `block.number` counts parent-chain blocks. STARR uses timestamps only.

## Reviews

- The Uniswap v4 security foundations checklist (uniswap-ai).
- An AI-assisted audit with Pashov's solidity-auditor (v4.1). Its findings and fixes are tracked in issues #64 and #73.
- An AI-assisted review of the fee rights, the vault and the factory ([#93](https://github.com/sebastianlujan/STAAR/issues/93)). Its Low findings are fixed in [#210](https://github.com/sebastianlujan/STAAR/issues/210); M-1 is open in #209.

None is a professional audit.
