# Frontend integration contract

The app in `web/` talks to the backend only through what this page lists. It covers `develop` at `6d67b36`, plus the API that two open issues will add:

- **Lands with #106**: one hook and one seat contract serve every basket, keyed by the basket address. Names and argument order below are agreed. Selectors and exact signatures get filled in when that code merges, so do not hard-code them before then.
- **Lands with #84**: the basket factory and registry. The same rule applies.

Everything else on this page has been checked. Selectors and topics come from `cast sig` and `cast sig-event`. Uniswap layouts come from the `v4-periphery` source. Every periphery selector listed here appears in the deployed bytecode on chain 4663, and the router layout was tested on-chain.

Conventions:
- Amounts are raw integers (BigInt): USDG has 6 decimals, basket and leg tokens have 18. Read `decimals()` rather than assuming.
- A `Currency` is an `address` in the ABI.
- For time, use the timestamp of the `latest` block, never the local clock.

## 1. Overview

| Actor | Does |
| --- | --- |
| Investor | Mints and redeems the basket; swaps BASKET and USDG |
| LP | Adds and removes liquidity in the BASKET/USDG pool; earns fees and rent |
| Curator | Bids for the pool's seat; earns the grade fee while seated and claims it |
| Keeper (anyone) | Pokes the grade, drips rent, settles auctions |

- **Unseated:** LPs earn the grade fee `feeByNotch(notch)` on every swap.
- **Seated:** the LP fee is 0. The hook takes the same grade fee from each swap and mints it to the curator as ERC-6909 claims in the PoolManager.
- **During a term:** LPs receive the winning rent as `drip` donates it to in-range liquidity.

## 2. Network and config

### Wallet network (#95)

```js
await ethereum.request({ method: 'wallet_addEthereumChain', params: [{
  chainId: '0x71ddf', // 466399
  chainName: config.chainName,
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: [new URL(config.rpc, location.origin).href], // https tunnel origin + /rpc
}] });
```

466399 is the fork's chain id, not Robinhood Chain's 4663, so signatures made on the fork cannot be replayed on mainnet. Before reading anything, check that `eth_chainId` returns `0x71ddf`. The grade card's `CHAIN_ID = 4663` does not apply on the fork.

### `GET /config.json`

The file is served as-is (see `ops/fork/config.example.json`). It returns 503 `{ "error": "config not published" }` when missing. It is same-origin only: no CORS headers.

| Field | Type | Meaning |
| --- | --- | --- |
| `chainId` | number | `466399` |
| `chainName` | string | Wallet display name |
| `rpc` | string | `/rpc`, relative to the page origin |
| `faucet` | address | The faucet's funding account (not used by the app) |
| `tokens.USDG` | address | Quote token |
| `tokens.legs[]` | `{ symbol, address }` | Leg tokens the faucet hands out |
| `periphery` | object | `poolManager`, `positionManager`, `universalRouter`, `permit2`, `v4Quoter`, `stateView` |
| `oracle` | address | `StarrRiskOracle` |
| `factory` | address | Basket factory; zero until #84 |
| `baskets[]` | `{ name, vault, hook, seat, poolId }` | One entry per basket. After #106, every entry has the same `hook` and `seat`. After #84, read the list from the factory instead |

Zero addresses in the example file are placeholders.

### `POST /faucet`

Send `content-type: application/json` with the body `{ "address": "0x..." }`. A grant is 0.05 ETH, 2,500 USDG and 2 of each leg token, sent as separate transactions. Same-origin only.

| Status | Body |
| --- | --- |
| 200 | `{ "hashes": ["0x...", ...] }` (wait for each receipt) |
| 400 | `{ "error": "invalid address" }` or `{ "error": "bad request" }` |
| 415 | `{ "error": "expected application/json" }` |
| 429 | `{ "error": "faucet already used, try again in 24 hours" }`: one grant per address and three per client IP in any 24 hours |
| 502 | `{ "error": "faucet transfer failed" }` |
| 503 | `{ "error": "faucet not configured" }` |

### `POST /rpc`

JSON-RPC, single or batch (at most 50 requests and 64 KB), with CORS. Only these methods are allowed:

`eth_call`, `eth_getBlockByNumber`, `eth_getBlockByHash`, `eth_blockNumber`, `eth_chainId`, `eth_getCode`, `eth_getBalance`, `eth_getStorageAt`, `net_version`, `web3_clientVersion`, `eth_sendRawTransaction`, `eth_estimateGas`, `eth_gasPrice`, `eth_maxPriorityFeePerGas`, `eth_feeHistory`, `eth_getTransactionCount`, `eth_getTransactionReceipt`, `eth_getTransactionByHash`.

Any other method gets error `-32601`. That includes `eth_getLogs`, filters, subscriptions and `eth_sendTransaction`. As a result:
- Read state with `eth_call`.
- Take events from the receipts of the user's own transactions.
- Poll `eth_blockNumber` to notice new blocks.
- Store LP token ids locally.

## 3. Reads

All reads go through `eth_call`. Read one screen at a single block number, the way `web/grade-card/chain.mjs` does.

### Basket list and basket page

| Call | Selector | Returns |
| --- | --- | --- |
| vault `name()` / `symbol()` / `decimals()` / `totalSupply()` | `0x06fdde03` / `0x95d89b41` / `0x313ce567` / `0x18160ddd` | string / string / `uint8` (18) / `uint256` |
| vault `legs()` | `0xf4f33094` | `(address[] tokens, uint256[] units)`, units of each leg per 1e18 shares |
| oracle `riskOf(address basket)` | `0x9192724e` | `(uint8 notch, bool frozen)`, notch 0 = A+ to 11 = D- |
| ERC-20 `balanceOf(address)` | `0x70a08231` | `uint256` |
| ERC-20 `allowance(address owner, address spender)` | `0xdd62ed3e` | `uint256` |
| StateView `getSlot0(bytes32 poolId)` | `0xc815641c` | `(uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)` |
| StateView `getLiquidity(bytes32 poolId)` | `0xfa6793d5` | `uint128` in-range liquidity |

The grade card's detail reads (sigma, beta, moments, feeds, pause flags) and its freeze-reason logic are in `web/grade-card/chain.mjs` and `model.mjs`. Reuse them; their selectors match `cast sig`.

Do not display `slot0.lpFee` as the pool fee. The hook overrides the fee on every swap and never stores it. Show `feeByNotch(notch)` when unseated. When seated, show "0 to LPs, grade fee to the curator".

### Pool key (lands with #106)

`PoolKey = (address currency0 = basket vault, address currency1 = USDG, uint24 fee = 0x800000, int24 tickSpacing, address hooks = hook)`.

- `0x800000` is the dynamic-fee flag.
- `tickSpacing` comes from the hook singleton; the getter name lands with #106.
- `poolId = keccak256(abi.encode(currency0, currency1, fee, tickSpacing, hooks))`. Check that it matches `poolId` in the config.

### Hook (lands with #106)

The single hook exposes the oracle, the factory, the quote token, the tick spacing and the fee schedule, including `feeByNotch(uint8 notch) returns (uint24 pips)`, where 1e6 = 100%. Today each basket has its own hook with `RISK_READER()`, `BASKET()`, `CURRENCY0()`, `CURRENCY1()`, `TICK_SPACING()`, `SEAT()` and `feeByNotch(uint8)`, and that is what the grade card reads now.

### Swap quote

| Call | Selector | Returns |
| --- | --- | --- |
| V4Quoter `quoteExactInputSingle(((address,address,uint24,int24,address) poolKey, bool zeroForOne, uint128 exactAmount, bytes hookData))` | `0xaa9d21cb` | `(uint256 amountOut, uint256 gasEstimate)` |
| Permit2 `allowance(address user, address token, address spender)` | `0x927da105` | `(uint160 amount, uint48 expiration, uint48 nonce)` |

The quoter is not a view function, so call it only through `eth_call`. Pass `hookData` as `0x`.

### Positions

| Call | Selector | Returns |
| --- | --- | --- |
| PositionManager `ownerOf(uint256 tokenId)` | `0x6352211e` | `address` |
| PositionManager `getPositionLiquidity(uint256 tokenId)` | `0x1efeed33` | `uint128` |
| PositionManager `getPoolAndPositionInfo(uint256 tokenId)` | `0x7ba03aad` | `(PoolKey, uint256 info)`: `tickLower` is the int24 at bits 8..31 and `tickUpper` the int24 at bits 32..55 (sign-extend both) |
| PositionManager `nextTokenId()` | `0x75794a3c` | `uint256` |

The PositionManager does not enumerate positions per owner. Keep the token ids from mint receipts (section 4).

### Owed legs and curator claims

| Call | Selector | Returns |
| --- | --- | --- |
| vault `owed(address token, address account)` | `0x28079e4a` | `uint256` owed from redeems that could not send the leg; read it for each leg |
| PoolManager `balanceOf(address owner, uint256 id)` | `0x00fdd58e` | `uint256` claims; `id = uint256(uint160(currency))`. Read both pool currencies |
| PoolManager `isOperator(address owner, address operator)` | `0xb6363cf2` | `bool`: whether the seat may burn the owner's claims |

### Seat and epoch state (lands with #106)

| Call | Returns |
| --- | --- |
| `manager(address basket)` | `address` of the seated curator; zero outside a term |
| `auction(address basket)` | `(address bidder, uint40 end, uint256 amount)`; all zero when no auction is open |
| `term(address basket)` | `(address manager, uint40 end)` of the current or last term |
| `refunds(address bidder)` | `uint256` withdrawable, global across baskets |
| `minRent(uint8 notch)`, `AUCTION_DURATION()`, `TERM_DURATION()` | Bid floor in USDG units, and durations in seconds. These are seat-wide on develop; #106 decides whether they stay global |

## 4. Writes

Simulate every write first with `eth_call` from the user's address. The simulation returns the revert data that wallets often hide. Send `value: 0` everywhere: no pool uses native ETH.

### Mint, redeem, claim (#96)

1. For each leg `i`, if `allowance(user, vault)` is short, call leg `approve(address vault, uint256 need_i)` (`0x095ea7b3`), where `need_i = ceil(shares * units_i / 1e18)`.
2. vault `mint(uint256 shares, address receiver) returns (uint256[] amounts)` (`0x94bf804d`).
   Emits `Minted(address indexed caller, address indexed receiver, uint256 shares, uint256[] amounts)`, topic `0x09a6b7fc897b2b2cb269f200c545ec63a2e2e2333c6c67a401474f3e769d2d5c`.

**Redeem** needs no approval: vault `redeem(uint256 shares, address receiver) returns (uint256[] amounts)` (`0x7bde82f2`).
- Emits `Redeemed(address indexed caller, address indexed receiver, uint256 shares, uint256[] amounts)`, topic `0xc7fcc6bd320aad050209d36569123a0fe001546ec1d361d6ebabf456b9c8ab29`.
- Each leg that cannot be sent (paused or blocklisted) is owed instead and emits `LegOwed(address indexed token, address indexed receiver, uint256 amount)`, topic `0x7932387a6916e88908f2110a2983d5f02ba57f24dd7f180222c7a684597b7ec1`.

**Claim an owed leg:** vault `claim(address token) returns (uint256 amount)` (`0x1e83409a`).
- Emits `Claimed(address indexed token, address indexed account, uint256 amount)`, topic `0xf7a40077ff7a04c7e61f6f26fb13774259ddf1b6bce9ecf26a8276cdd3992683`.
- Returns 0 and emits nothing when nothing is owed.

### Swap BASKET and USDG (#97)

1. **USDG only, once:** USDG `approve(address permit2, uint256 max)` (`0x095ea7b3`). Skip this step for BASKET. The vault permanently reports an infinite allowance to Permit2, and `approve(permit2, x)` with `x < max` reverts `Permit2AllowanceIsFixedAtInfinity()`.
2. If the Permit2 allowance is short or expired: Permit2 `approve(address token, address spender, uint160 amount, uint48 expiration)` (`0x87517c45`), with `spender = universalRouter` and `expiration` a future unix time.
3. Quote (section 3). Set `minOut` = the quote minus the user's slippage.
4. UniversalRouter `execute(bytes commands, bytes[] inputs, uint256 deadline)` (`0x3593564c`):

```text
commands  = 0x10                                  // V4_SWAP
inputs[0] = abi.encode(bytes actions, bytes[] params)
actions   = 0x060c0f                              // SWAP_EXACT_IN_SINGLE, SETTLE_ALL, TAKE_ALL
params[0] = abi.encode(ExactInputSingleParams)    // one dynamic tuple, so it starts with offset 0x20
            ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) poolKey,
             bool zeroForOne, uint128 amountIn, uint128 amountOutMinimum, uint256 minHopPriceX36, bytes hookData)
            minHopPriceX36 = 0 (off), hookData = 0x
params[1] = abi.encode(address currencyIn, uint256 amountIn)   // SETTLE_ALL: the most to pay
params[2] = abi.encode(address currencyOut, uint256 minOut)    // TAKE_ALL: the least to receive
```

`zeroForOne = (currencyIn == currency0)`. BASKET to USDG is `true` once the basket is `currency0` (#84). The deployed router accepts only this six-field layout. The older layout without `minHopPriceX36` reverts with empty data.

### Add and remove liquidity (#98)

**Add:**
1. USDG `approve(permit2, max)` once. BASKET skips this, as above.
2. Permit2 `approve(token, positionManager, amount, expiration)` for both currencies.
3. PositionManager `modifyLiquidities(bytes unlockData, uint256 deadline)` (`0xdd46508f`):

```text
unlockData = abi.encode(bytes actions, bytes[] params)
actions    = 0x020d                              // MINT_POSITION, SETTLE_PAIR
params[0]  = abi.encode(PoolKey key, int24 tickLower, int24 tickUpper, uint256 liquidity,
                        uint128 amount0Max, uint128 amount1Max, address owner, bytes hookData)
params[1]  = abi.encode(address currency0, address currency1)
```

- `tickLower` and `tickUpper` must be multiples of `tickSpacing`.
- Compute `liquidity` from the desired amounts at `slot0.sqrtPriceX96` with the standard v4 `LiquidityAmounts.getLiquidityForAmounts`.
- `amountMax` = the amount plus slippage.

**Token id:** in the mint receipt, find the log whose address is the PositionManager, whose `topic0` is `Transfer` (`0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef`), which has 4 topics, and whose `topics[1]` is zero. `tokenId = topics[3]`. ERC-20 `Transfer` logs have 3 topics. Store the id.

**Remove:** call `modifyLiquidities` with one of these. No approvals are needed; the caller must own or be approved for the token id.

| Goal | `actions` | `params` |
| --- | --- | --- |
| Partial exit | `0x0111` (DECREASE_LIQUIDITY, TAKE_PAIR) | `abi.encode(uint256 tokenId, uint256 liquidity, uint128 amount0Min, uint128 amount1Min, bytes hookData)`, `abi.encode(address currency0, address currency1, address recipient)` |
| Full exit | `0x0311` (BURN_POSITION, TAKE_PAIR) | `abi.encode(uint256 tokenId, uint128 amount0Min, uint128 amount1Min, bytes hookData)`, then the same TAKE_PAIR |
| Collect fees and rent | `0x0111` with `liquidity = 0` | As for a partial exit |

### Seat and curator fees (#99, lands with #106)

| Action | Transactions |
| --- | --- |
| Bid | USDG `approve(seat, amount)`, then `bid(address basket, uint256 amount)`. The seat pulls USDG with `transferFrom`, not Permit2 |
| Settle | `settle(address basket)`, anyone, once the auction has ended |
| Refund | `withdrawRefund()`, global; returns without effect when nothing is owed |
| Drip | `drip(address basket)`, anyone |
| Claim fees | Once: PoolManager `setOperator(address seat, bool true)` (`0x558a7297`), which emits `OperatorSet(address indexed owner, address indexed operator, bool approved)` (`0xceb576d9f15e4e200fdb5096d64d5dfd667e16def20c1eefd14256d8e3faa267`). Then `claimFees(address currency, uint256 amount)`, global, at most `balanceOf(owner, id)`. Claims are only ever burned from the caller |

These events exist on develop: `BidPlaced(bidder, amount, end)`, `Settled(manager, rent, termEnd)`, `RefundWithdrawn(bidder, amount)`, `Dripped(rent)` and `FeesClaimed(owner, currency, amount)`. Their keyed forms and topics land with #106.

### Poke the grade (#99)

oracle `poke(address basket)` (`0xb1a997ac`). Anyone may call it.
- Emits `Poked(address indexed basket, uint8 notch, bool frozen, uint256 sigma)`, topic `0x2486adf417333218841ad1478fbbcc061e92e48bfd08c355a00096b544acd7a7`.
- Read `riskOf` again afterwards.

### Basket factory (#84, #85, lands with #84)

The factory creates basket tokens only. It is ownerless and immutable.
- Planned views: `isBasket(address)`, `basketCount()`, `basketAt(i)` and `predecessorOf(vault)`. The predecessor is zero or an earlier basket, the version link for a rebalance.
- Planned event: `BasketCreated`.
- Each basket's vault sorts below USDG, so the basket is always `currency0`.
- Anyone creates a basket's pool through PoolManager `initialize(PoolKey key, uint160 sqrtPriceX96) returns (int24 tick)` (`0x6276cbbe`). After #106, the hook rejects any start price more than 1% away from the basket's NAV.
- Until #84 lands, list baskets from `config.baskets`.

## 5. Rules the UI must respect

- **Frozen grade:** while `riskOf` reads frozen, swaps and bids revert. Disable both and show the reason from `frozenReasons` in `model.mjs`.
  - A basket that was never poked reads `(11, true)`.
  - A grade not poked within 25h (73h from Saturday to Monday) reads frozen, so a keeper poke can clear it.
- **Exits always work:** remove liquidity, redeem, claim owed legs, mint, `withdrawRefund`, `claimFees`, `settle` and `drip` all work while frozen. The hook only hooks pool initialization and swaps, and the vault never reads the oracle.
- **Epoch windows:** these are develop's rules, applied per basket after #106.
  - *Idle* (`auction.end == 0` and `now >= term.end`): the first bid of at least `minRent(notch)` opens an auction that ends at `now + AUCTION_DURATION`.
  - *Open* (`now < auction.end`): a new bid must be at least `max(minRent(notch), amount + ceil(amount * 5%))`. A bid with under 5 minutes left moves the end to `now + 5 minutes`. The outbid amount moves to `refunds`.
  - *Ended* (`auction.end != 0` and `now >= auction.end`): bids revert. Offer `settle`.
  - *Term*: settle seats the winner until `settle time + TERM_DURATION`. Bids revert until `term.end`.
  - Read the durations on-chain. Develop's deploy script uses 15 minutes and 1 day.
- **Drip:** rent vests linearly over the term. Each `drip` donates at most one hour's share. When nothing is due or no liquidity is in range, it returns without effect and emits no `Dripped`, so check the receipt.
- **Rounding:** mint pulls `ceil(shares * units / 1e18)` of each leg, and redeem pays out `floor(...)`. Use the same math for previews.
- **Seated claims** accrue in each swap's unspecified currency, which is the output currency for exact-input swaps. A curator can therefore hold claims in both currencies.
- **Quoter partial fill:** when liquidity is short, the quoter returns the output of a partial fill instead of reverting. Compare the quote's price with the spot price from `getSlot0`, and warn or refuse when the price impact exceeds the slippage setting. Always pass `amountOutMinimum`.
- **Deadlines and slippage:** pass a deadline to `execute` and `modifyLiquidities`. Set every min and max from a fresh read.

### Decoding errors

Unwrap before looking anything up:
- `ExecutionFailed(uint256 commandIndex, bytes message)` (`0x2c4029e9`): decode `message`.
- `WrappedError(address target, bytes4 selector, bytes reason, bytes details)` (`0x90bfb865`): a hook call failed. Decode `reason`; `details` is `HookCallFailed()` (`0xa9e35b2f`).
- `UnexpectedRevertBytes(bytes)` (`0x6190b2b0`, quoter): decode the inner bytes.
- Empty revert data from `execute` means the input was encoded wrong.

| Error | Selector | Tell the user |
| --- | --- | --- |
| `StarrBasketVault_ZeroShares()` | `0xb137ccc5` | Enter an amount above zero. |
| `TransferFromFailed()` | `0x7939f424` | A token approval or balance is too low. |
| `TransferFailed()` | `0x90b8ec18` | The token refused the transfer (paused or blocklisted). Try again later. |
| `InsufficientBalance()` | `0xf4d678b8` | Not enough basket shares. |
| `Permit2AllowanceIsFixedAtInfinity()` | `0x3f68539a` | App bug: BASKET needs no Permit2 approval. |
| `StarrRiskOracle_InvalidBasket()` | `0x76499fd9` | This basket has no legs to grade. |
| `StarrRiskOracle_UnknownAsset(address)` | `0x0c75c434` | A leg has no registered price feed. |
| `AllowanceExpired(uint256)` | `0xd81b2f2e` | The Permit2 approval expired. Approve again. |
| `InsufficientAllowance(uint256)` | `0xf96fb071` | The Permit2 approval is below the amount. Approve again. |
| `V4TooLittleReceived(uint256,uint256)` | `0x8b063d73` | The price moved past your slippage limit. |
| `V4TooMuchRequested(uint256,uint256)` | `0x12bacdd3` | The swap needed more input than allowed. |
| `TransactionDeadlinePassed()` | `0x5bf6f916` | The deadline passed. Submit again. |
| `DeadlinePassed(uint256)` | `0xbfb22adf` | The deadline passed. Submit again. |
| `NotApproved(address)` | `0x0ca968d8` | You do not own this position. |
| `MaximumAmountExceeded(uint128,uint128)` | `0x31e30ad0` | The price moved: adding needs more than your maximum. |
| `MinimumAmountInsufficient(uint128,uint128)` | `0x12816f22` | The price moved: removing returns less than your minimum. |
| `PoolNotInitialized()` | `0x486aa307` | This pool does not exist yet. |
| `Panic(uint256)` code `0x11`, from `claimFees` | `0x4e487b71` | Approve the seat as operator, or claim at most your balance. |

The seat and hook error names below are as on develop. Their selectors land with #106.

| Error | Tell the user |
| --- | --- |
| `StarrHook_Frozen()`, inside `WrappedError` | Swaps are paused while the grade is frozen. |
| `StarrSeatAuction_Frozen()` | Bidding is paused while the grade is frozen. |
| `StarrSeatAuction_TermActive()` | A term is running. Bidding reopens when it ends. |
| `StarrSeatAuction_AuctionEnded()` | Bidding has closed. Settle the auction. |
| `StarrSeatAuction_NoAuction()` | There is no auction to settle. |
| `StarrSeatAuction_AuctionNotEnded()` | The auction is still running. |
| `StarrSeatAuction_BidTooLow()` | Bid at least the floor shown. |

## 6. Pointers

| Section | Issue |
| --- | --- |
| Wallet network, config, faucet, RPC | #95; the fork itself is #89 |
| Encoders for the router, PositionManager, Permit2 and vault | #94 |
| Mint, redeem, claim | #96 |
| Swap | #97 |
| Add and remove liquidity | #98 |
| Seat, curator fees, drip, poke | #99 |
| Basket factory and first launch | #84, #85 |
| Hook and seat singletons | #106 |
| Smoke run that exercises every call here | #89 |
