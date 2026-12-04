# STARR demo video script (target 4:30, hard limit 5:00, your own voice)

About 600 spoken words at ~140 wpm. Brackets are what is on screen.

## 0:00-0:35 Problem
[Robinhood Chain explorer: stock token pools]
"Stocks now trade onchain, around the clock, on Robinhood Chain. But a liquidity provider in a basket of stocks faces two risks a crypto LP never priced: the market can move hard while the venue is closed, and a single grade of risk is nowhere onchain. Pools charge the same fee whether the basket is calm or about to gap. LPs get picked off, and whoever manages the pool pays nothing for that risk."

## 0:35-1:40 How STARR works
[README "How it works" diagram]
"STARR is a Uniswap v4 hook that grades every basket's risk onchain, from Chainlink feeds, once a weekday at 21:05 UTC.
- The oracle samples each leg with verified round hints, so nobody can cherry-pick a price.
- It models volatility with an EWMA and a single-index market model, and maps it to a letter grade, from A down to D, on a twelve-step scale. (Do not say "twelve grades": only eight are reachable until the distance-to-default step lands, see PR #242.)
- The grade drives two things. First, the swap fee: in beforeSwap the hook overrides the LP fee by notch, from 0.01% to 0.15%. Second, the rent: the right to manage the pool for a day is auctioned, and its floor rises with the grade, from 10 to 150 USDG a day.
- Both numbers come from a loss-versus-rebalancing model: the riskier the basket, the more an arbitrageur extracts, so the more the manager must pay LPs."

## 1:40-2:20 Why it is different
[README "Prior art" table]
"am-AMM, Bunni and Arbiter auction the pool manager too, but their floor is a constant or a multiplier. STARR's floor is the risk itself, computed onchain and verifiable. And it fails closed: a stale feed, a paused stock token or a skipped sample freezes the grade instead of trading on bad data."

## 2:20-3:50 Live demo
[Terminal + explorer.testnet.chain.robinhood.com]
1. "This is the Robinhood Chain testnet. It has no Chainlink feeds, so our keeper mirrors the real mainnet rounds into it, same round ids." [keeper `mirror` output]
2. "The keeper's tick samples every ready day, settles auctions and drips rent, every 15 minutes from GitHub Actions." [keeper `tick` log, tx links]
3. "Here is the basket's grade, and the fee it implies." [grade card / `riskOf` call]
4. "A swap pays the graded fee." [swap tx]
5. "A bid takes the seat; after the auction it settles, and the rent flows to LPs as the keeper drips it." [bid, settle, drip txs]

## 3:50-4:20 Proof it is real
[CI badge, test output]
"Over 200 unit tests, fuzzing on the swap and auction sequences, a gas snapshot in CI, an end-to-end fork test of the testnet deploy, and every partner integration linked to its line in the README."

## 4:20-4:30 Close
"STARR: the risk grade becomes the price of liquidity. Thank you."

## Before recording
- Replace every claim you cannot show live with what you can (keep only real tx links).
- Check the numbers against `sim/out/params.json` on the day: fees and floors are calibrated there.
- Record in one take per section; cut, no AI voice.
