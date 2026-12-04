# Frontend integration contract

The app in `web/` talks to the backend only through what this page lists. It covers `develop` at `8ae737e`: one hook and one seat contract serve every basket, keyed by the basket address (#106, [ADR 0010](adr/0010-modular-singletons.md)), and the factory creates the baskets (#84).

Everything on this page has been checked. Selectors and topics come from `cast sig` and `cast sig-event` on the real signatures, with structs and `Currency` as their ABI types. Uniswap layouts come from the `v4-periphery` source. Every periphery selector listed here appears in the deployed bytecode on chain 4663, and the router layout was tested on-chain.

Conventions:
- Amounts are raw integers (BigInt): USDG has 6 decimals, basket and leg tokens have 18. Read `decimals()` rather than assuming.
- A `Currency` is an `address` in the ABI.
- For time, use the timestamp of the `latest` block, never the local clock.

## 1. Overview

| Actor | Does |
| --- | --- |
| Investor | Mints and redeems the basket; swaps BASKET and USDG |
| LP | Adds and removes liquidity in the BASKET/USDG pool; earns fees and rent |
| Curator | Bids for a basket pool's seat; earns the grade fee while seated and claims it |
| Keeper (anyone) | Pokes the grade, drips rent, settles auctions |
| Creator (anyone) | Creates a basket in the factory and opens its pool at NAV |

- **Unseated:** LPs earn the grade fee `feeByNotch(notch)` on every swap.
- **Seated:** the LP fee is 0. The hook takes the same grade fee from each swap and mints it to the curator as ERC-6909 claims in the PoolManager.
- **During a term:** LPs receive the winning rent as it accrues: before every swap, add and removal the hook donates the rent accrued so far to the liquidity in range, and `drip` does the same for idle pools.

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
| `factory` | address | `StarrBasketFactory` |
| `baskets[]` | `{ symbol, name, vault, hook, seat, poolId }` | One entry per basket; every entry has the same `hook` and `seat`. The factory is the source of truth for which baskets exist (section 3) |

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
| factory `basketCount()` | `0x4dab0576` | `uint256` |
| factory `basketAt(uint256 index)` | `0x98342efd` | `address`, in creation order; `Panic(0x32)` when `index >= basketCount()` |
| factory `isBasket(address token)` | `0xeb44d482` | `bool`: whether the factory created it |
| factory `predecessorOf(address basket)` | `0xea06ff96` | `address` the basket succeeds ([ADR 0011](adr/0011-rebalancing-by-versions.md)), zero for none. The creator's claim, not a proof |
| factory `ORACLE()` / `QUOTE()` | `0x38013f02` / `0x9c579839` | oracle `address` / USDG `address` |

List baskets with `basketCount()` and `basketAt(i)`; `config.baskets` only adds display names.

The grade card's detail reads (sigma, beta, moments, feeds, pause flags) and its freeze-reason logic are in `web/grade-card/chain.mjs` and `model.mjs`. Reuse them; their selectors match `cast sig`.

Do not display `slot0.lpFee` as the pool fee. The hook overrides the fee on every swap and never stores it. Show `feeByNotch(notch)` when unseated. When seated, show "0 to LPs, grade fee to the curator".

### Pool key

`hook.poolKeyOf(basket)` returns `PoolKey = (address currency0 = basket vault, address currency1 = USDG, uint24 fee = 0x800000, int24 tickSpacing = hook.TICK_SPACING(), address hooks = hook)`.

- `0x800000` is the dynamic-fee flag.
- `poolKeyOf` is a pure derivation, so it returns a key before the pool exists. The pool exists once `getSlot0(poolId).sqrtPriceX96 != 0`.
- `poolId = keccak256(abi.encode(currency0, currency1, fee, tickSpacing, hooks))`. Check that it matches `poolId` in the config.

### Hook

| Call | Selector | Returns |
| --- | --- | --- |
| hook `QUOTE()` | `0x9c579839` | `address` USDG, every pool's currency1 |
| hook `REGISTRY()` | `0x06433b1b` | `address` of the basket factory |
| hook `RISK_READER()` | `0x12d05492` | `address` of the oracle |
| hook `SEATS()` | `0x94736694` | `address` of the seat auction, which the hook deployed |
| hook `TICK_SPACING()` | `0x46ca626b` | `int24`, every pool's tick spacing |
| hook `feeByNotch(uint8 notch)` | `0x6584b7cd` | `uint24` pips, 1e6 = 100%; notches above 11 read as 11 |
| hook `poolKeyOf(address basket)` | `0x8652edf9` | `(address,address,uint24,int24,address)` PoolKey |

The old per-basket getters `BASKET()`, `CURRENCY0()`, `CURRENCY1()` and `SEAT()` are gone: a pool's basket is its `currency0`.

Deployed fees come from `sim/out/params.json` ([sim/README.md](../sim/README.md), #139): `[100, 100, 100, 100, 127, 173, 233, 310, 398, 608, 1004, 1500]` pips by notch, 0.01% to 0.15%. Read `feeByNotch` rather than hard-coding them.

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
| PositionManager `getPoolAndPositionInfo(uint256 tokenId)` | `0x7ba03aad` | `(PoolKey poolKey, uint256 info)`; read the pool key to remove a position without knowing its basket |
| PositionManager `getPoolAndPositionInfo(uint256 tokenId)` | `0x7ba03aad` | `(PoolKey, uint256 info)`: `tickLower` is the int24 at bits 8..31 and `tickUpper` the int24 at bits 32..55 (sign-extend both) |
| PositionManager `nextTokenId()` | `0x75794a3c` | `uint256` |

The PositionManager does not enumerate positions per owner. Keep the token ids from mint receipts (section 4).

### Owed legs and curator claims

| Call | Selector | Returns |
| --- | --- | --- |
| vault `owed(address token, address account)` | `0x28079e4a` | `uint256` owed from redeems that could not send the leg; read it for each leg |
| PoolManager `balanceOf(address owner, uint256 id)` | `0x00fdd58e` | `uint256` claims; `id = uint256(uint160(currency))`. Read both pool currencies |
| PoolManager `isOperator(address owner, address operator)` | `0xb6363cf2` | `bool`: whether the seat may burn the owner's claims |

### Seat and epoch state

| Call | Selector | Returns |
| --- | --- | --- |
| seat `manager(address basket)` | `0xd4d2e7f2` | `address` of the seat holder; zero outside a term |
| seat `auction(address basket)` | `0x38dea895` | `(address bidder, uint40 end, uint256 amount)`; all zero when no auction is open |
| seat `term(address basket)` | `0x0bb40bbd` | `(address manager, uint40 end)` of the current or last term |
| seat `refunds(address bidder)` | `0xbc3da535` | `uint256` withdrawable, global across baskets |
| seat `minRent(uint8 notch)` | `0x07d8c2ae` | `uint256` bid floor in USDG units, global; notches above 11 read as 11 |
| seat `lvrRent(address basket)` | `0xceb74f4d` | `uint256` LVR part of the floor in USDG units: the opening bid's snapshot while an auction is open, else the live value |
| seat `AUCTION_DURATION()` / `TERM_DURATION()` | `0xa271e525` / `0xa3dbd329` | `uint40` seconds, global |
| seat `HOOK()` | `0xa54eb242` | `address` of the hook |

The seat has no getter for a basket's rent, carry or last drip. Take the rent from the `Settled` receipt.

Deployed floors come from `sim/out/params.json` (#139): 10 USDG per 1-day term for notches 0 to 3, rising to 150 USDG at notch 11 (`10e6` to `150e6` units).

## 4. Writes

Simulate every write first with `eth_call` from the user's address. The simulation returns the revert data that wallets often hide. Send `value: 0` everywhere: no pool uses native ETH.

### Mint, redeem, claim (#96)

1. For each leg `i`, if `allowance(user, vault)` is short, call leg `approve(address vault, uint256 need_i)` (`0x095ea7b3`), where `need_i = ceil(shares * units_i / 1e18)`.
2. vault `mint(uint256 shares, address receiver) returns (uint256[] amounts)` (`0x94bf804d`).
   Emits `Minted(address indexed caller, address indexed receiver, uint256 shares, uint256[] amounts)`, topic `0x09a6b7fc897b2b2cb269f200c545ec63a2e2e2333c6c67a401474f3e769d2d5c`.

**Redeem** needs no approval: vault `redeem(uint256 shares, address receiver) returns (uint256[] amounts)` (`0x7bde82f2`).
- Emits `Redeemed(address indexed caller, address indexed receiver, uint256 shares, uint256[] amounts)`, topic `0xc7fcc6bd320aad050209d36569123a0fe001546ec1d361d6ebabf456b9c8ab29`.
- Each leg that cannot be sent (paused or blocklisted) is owed instead and emits `LegOwed(address indexed token, address indexed receiver, uint256 amount)`, topic `0x7932387a6916e88908f2110a2983d5f02ba57f24dd7f180222c7a684597b7ec1`.

**Claim an owed leg:** vault `claim(address token, address to) returns (uint256 amount)` (`0x21c0b342`): pays the caller's owed amount of `token` to `to`.
- The vault on the live fork (checked 2026-12-02) does not contain `0x21c0b342`, so the app reports claim as unavailable until the fork is redeployed.
- Emits `Claimed(address indexed token, address indexed account, address indexed to, uint256 amount)`, topic `0x913c992353dc81b7a8ba31496c484e9b6306bd2f6c509a649a38fdf5e1c953b2`.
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

`zeroForOne = (currencyIn == currency0)`. BASKET to USDG is `true`: the basket is always `currency0`. The deployed router accepts only this six-field layout. The older layout without `minHopPriceX36` reverts with empty data.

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

### Seat and curator fees (#99)

| Action | Transactions |
| --- | --- |
| Bid | USDG `approve(seat, amount)` (`0x095ea7b3`), then `bid(address basket, uint256 amount)` (`0x59d667a5`). The seat pulls USDG with `transferFrom`, not Permit2. The basket's pool must be initialized |
| Settle | `settle(address basket)` (`0x6a256b29`), anyone after the auction ends: activate a healthy seat within one hour, or credit the expired bid for refund thereafter |
| Refund | `withdrawRefund()` (`0x110f8874`), global; returns without effect when nothing is owed |
| Drip | `drip(address basket)` (`0x67a5cd06`), anyone |
| Claim fees | Once: PoolManager `setOperator(address seat, bool true)` (`0x558a7297`), which emits `OperatorSet(address indexed owner, address indexed operator, bool approved)` (`0xceb576d9f15e4e200fdb5096d64d5dfd667e16def20c1eefd14256d8e3faa267`). Then `claimFees(address currency, uint256 amount)` (`0x5c46ff99`), global across baskets, at most `balanceOf(owner, id)`. Claims are only ever burned from the caller |

The seat emits:

| Event | Topic |
| --- | --- |
| `BidPlaced(address indexed basket, address indexed bidder, uint256 amount, uint40 end)` | `0xf3ca99edd7bd8823189b792672c901e8527c9393e2a05f9df7222a339da365ab` |
| `Settled(address indexed basket, address indexed manager, uint256 rent, uint40 termEnd)` | `0x3211bcc3ea9cd826f7363b780befb90f799b9796459dae2825f4bb620c94c8d9` |
| `RefundWithdrawn(address indexed bidder, uint256 amount)` | `0x3d97f39b86d061200a7834082f5926e58ec10fd85a9d6930f497729d5e6cc35c` |
| `Dripped(address indexed basket, uint256 rent)` | `0x0daf449977d5acafa35195e10b3eb92f97839892a6653afaba222379b58d8a9b` |
| `FeesClaimed(address indexed owner, address currency, uint256 amount)` | `0xfe3464cd748424446c37877c28ce5b700222c5bc9f90d908afcc4e5cb22707ff` |

`Dripped` also appears in swap, add and remove receipts, emitted by the seat when the hook's accrual pays out rent, with no `Tipped`. The seat's `accrue(address basket)` (`0x6680ac0b`) is hook-only and reverts `StarrSeatAuction_NotHook()` (`0x15b8ba90`) for anyone else.

### Poke the grade (#99)

oracle `poke(address basket)` (`0xb1a997ac`). Anyone may call it.
- Emits `Poked(address indexed basket, uint8 notch, bool frozen, uint256 sigma)`, topic `0x2486adf417333218841ad1478fbbcc061e92e48bfd08c355a00096b544acd7a7`.
- Read `riskOf` again afterwards.

### Create a basket and open its pool (#84, #85)

The factory creates basket tokens only. It is ownerless and immutable. Anyone may call every step.

1. Pick legs registered in the oracle (oracle `assets()` (`0x71a97305`) lists them; `feedOf(address leg)` (`0x4b45e8a6`) is non-zero) and their units per 1e18 shares.
2. Mine a salt off-chain so the basket sorts below USDG: `address(uint160(uint256(keccak256(0xff ++ factory ++ keccak256(abi.encode(creator, predecessor, salt)) ++ initCodeHash))))` must be below `QUOTE()`, where `creator` is the account that will call `createBasket` and `initCodeHash` comes from factory `basketInitCodeHash(string name, string symbol, address[] legs, uint256[] units)` (`0xd24409dd`). Binding the creator and predecessor stops a front-runner from taking the address or rewriting the predecessor; `creatorOf(address basket)` (`0xdea5c2e0`) returns the creator.
3. factory `createBasket(string name, string symbol, address[] legs, uint256[] units, bytes32 salt, address predecessor) returns (address basket)` (`0xc057497b`).
   - Name and symbol are at most 32 bytes. `predecessor` is zero or an earlier basket, the version link for a rebalance.
   - The same salt and arguments again reverts: that basket already exists.
   - Emits `BasketCreated(address indexed basket, address indexed predecessor, string name, string symbol, address[] legs, uint256[] units)`, topic `0xd1fa136e93f225a94d0e1728302e8e292f271e617984ade720c947daf8fb0004`.
4. PoolManager `initialize(PoolKey key, uint160 sqrtPriceX96) returns (int24 tick)` (`0x6276cbbe`) with `key = hook.poolKeyOf(basket)`, once per basket.
   - NAV in USD per share, as a WAD: the sum over `legs()` of `units_i * answer_i / 10^decimals_i`, with each leg feed's `latestRoundData()` (`0xfeaf968c`) answer and `decimals()`. USDG counts as 1 USD. `navOf` in `web/src/domain/nav.ts` computes the same value, up to rounding.
   - `sqrtPriceX96 = sqrt(nav * 10^usdgDecimals / 10^36) * 2^96`. The hook rejects a price (not sqrt price) more than 1% from NAV with `StarrHook_InvalidPrice()`, and any other key with `StarrHook_InvalidPoolKey()`, both inside `WrappedError`.
5. Until step 4, bids revert with `StarrSeatAuction_PoolNotInitialized()`.

## 5. Rules the UI must respect

- **Frozen grade:** while `riskOf` reads frozen, swaps and bids revert. Disable both and show the reason from `frozenReasons` in `model.mjs`.
  - A basket that was never poked reads `(11, true)`.
  - A grade not poked within 25h (73h from Saturday to Monday) reads frozen, so a keeper poke can clear it.
- **Exits always work:** remove liquidity, redeem, claim owed legs, mint, `withdrawRefund`, `claimFees` and `drip` all work while frozen. The hook's liquidity callbacks only pay out accrued rent, read no grade and never revert, and the vault never reads the oracle.
- **Epoch windows:** each basket has its own; refunds are global.
  - *Idle* (`auction.end == 0` and `now >= term.end`), pool initialized: the first bid of at least `max(minRent(notch), lvrRent(basket))` opens an auction that ends at `now + AUCTION_DURATION`.
  - *Open* (`now < auction.end`): a new bid must be at least `max(minRent(notch), lvrRent(basket), amount + ceil(amount * 5%))`, with `lvrRent` fixed at the opening bid. A bid with under 5 minutes left moves the end to `now + 5 minutes`. The outbid amount moves to `refunds`.
  - *Ended* (`auction.end != 0` and `now >= auction.end`): bids revert. Before `auction.end + ACTIVATION_WINDOW`, `settle` activates a healthy seat. At or after that deadline it credits the winner’s refund without reading the oracle. Distinguish `Settled` and `AuctionExpired` events.
  - *Term*: settle seats the winner until `settle time + TERM_DURATION`. Bids revert until `term.end`.
  - Read the durations on-chain. Develop's deploy script uses 15 minutes and 1 day.
- **Rent:** rent vests linearly over the term and is paid out at most once per block, before the first swap, add or removal, or by `drip`. A payout donates everything owed since the last one; `drip` tips its caller at most one hour's tip out of it. When nothing is due it emits no `Dripped`, so check the receipt; with no liquidity in range the vested rent moves to the carry, which later payouts drain by its share of the time.
- **Gas for swaps and liquidity changes:** the first one in a block may pay out rent inside the hook, up to about 115k more gas (measured on the fork for the first payout of a term). An estimate taken in the same second as the last payout misses it, so estimate against the latest block and add a margin of at least 120k gas.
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
| `StarrHook_Frozen()`, inside `WrappedError` | `0xaaa1ec40` | Swaps are paused while the grade is frozen. |
| `StarrHook_InvalidPrice()`, inside `WrappedError` | `0x32f31d3f` | The start price is more than 1% from the basket's NAV. Refresh it and try again. |
| `StarrHook_InvalidPoolKey()`, inside `WrappedError` | `0x7ca21554` | App bug: open the pool with `poolKeyOf` of a factory basket. |
| `StarrHook_InvalidFeed(address)`, inside `WrappedError` | `0xfc2cf2a9` | A leg's price feed is stale or not positive, so the pool cannot open now. |
| `StarrSeatAuction_Frozen()` | `0x7ea5776f` | Bidding is paused while the grade is frozen. |
| `StarrSeatAuction_TermActive()` | `0xecf6c66c` | A term is running. Bidding reopens when it ends. |
| `StarrSeatAuction_AuctionEnded()` | `0xd6c15e27` | Bidding has closed. Settle the auction. |
| `StarrSeatAuction_NoAuction()` | `0x1ae622ce` | There is no auction to settle. |
| `StarrSeatAuction_AuctionNotEnded()` | `0xa3b4f4b1` | The auction is still running. |
| `StarrSeatAuction_BidTooLow()` | `0x19048890` | Bid at least the floor shown. |
| `StarrSeatAuction_PoolNotInitialized()` | `0xeea5e098` | This basket's pool is not open yet. Open it first. |
| `StarrBasketFactory_UnknownLeg(address)` | `0x3f54720f` | A leg has no registered price feed. |
| `StarrBasketFactory_UnknownPredecessor()` | `0xea36f2a0` | The predecessor is not a basket from this factory. |
| `StarrBasketFactory_BasketAboveQuote(address)` | `0xcee1a397` | App bug: mine a salt whose basket sorts below USDG. |
| `StarrBasketFactory_OracleNotLocked()` | `0x9956f877` | Deploy-time only: the factory requires a locked oracle registry. |
| `StarrBasketVault_InvalidLegs()` | `0x41aa3381` | Legs must be non-empty, distinct and non-zero, with non-zero units. |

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
| Fee and rent floor calibration | #139 |
| Smoke run that exercises every call here | #89 |
