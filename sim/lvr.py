"""LVR study: STARR's swap fee and seat rent floor per risk notch.

Run from the repository root with `python3 sim/lvr.py` (Python 3.10+, standard library only). It reads the market
and Tech basket feeds of contracts/script/Deploy.sol, prints realized volatilities and the schedule, and writes
sim/out/params.json, which Deploy._loadParams reads. The model and its assumptions are in sim/README.md.
"""

import bisect
import datetime
import json
import math
import pathlib
import random
import re
import time
import urllib.request
from itertools import accumulate

OUT = pathlib.Path(__file__).resolve().parent / 'out'
# The official RPC first: drpc's free plan caps a JSON-RPC batch at 3 calls
RPCS = (('https://rpc.mainnet.chain.robinhood.com', 50), ('https://robinhood.drpc.org', 3))
# Deploy.sol setUp(): the market feed, then the basket legs (one share each); all have 8 decimals
FEEDS = {
    'SPY': '0x319724394D3A0e3669269846abE664Cd621f9f6A',
    'QQQ': '0x80901d846d5D7B030F26B480776EE3b29374C2ae',
    'NVDA': '0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15',
    'TSLA': '0x4A1166a659A55625345e9515b32adECea5547C38',
}
LEGS = ('QQQ', 'NVDA', 'TSLA')
END_DATE = datetime.date(2026, 11, 30)  # pinned, so reruns read the same rounds
END_DAY = (END_DATE - datetime.date(1970, 1, 1)).days

TRADING_DAYS = 252
# Lower edges of the letter bands A, B, C, D in annual sigma (docs/risk-oracle.md); D's cap comes from the data
BAND_EDGES = (0.0, 0.12, 0.20, 0.30)
TURNOVER = 0.1  # daily volume / full-range-equivalent TVL, per trading day
V_REF = 100_000  # reference daily volume, USD
FEE_FLOOR = 100  # pips: the smallest standard Uniswap fee tier, 0.01%
FEE_CEIL = 999_998  # pips: StarrHook's _MAX_FEE
GRADES = [letter + sign for letter in 'ABCD' for sign in ('+', '', '-')]


def _batch(url, calls, tries=5):
    body = json.dumps([
        {'jsonrpc': '2.0', 'id': i, 'method': 'eth_call', 'params': [{'to': to, 'data': data}, 'latest']}
        for i, (to, data) in enumerate(calls)
    ]).encode()
    for k in range(tries):
        time.sleep(0.25 * 4**k)  # polite pacing, then backoff after a failure
        try:
            req = urllib.request.Request(url, body, {'content-type': 'application/json', 'user-agent': 'starr-sim'})
            with urllib.request.urlopen(req, timeout=30) as resp:
                return [bytes.fromhex(r['result'][2:]) for r in sorted(json.load(resp), key=lambda r: r['id'])]
        except (OSError, KeyError, ValueError):
            if k == tries - 1:
                raise


def eth_calls(calls):
    """`eth_call` results in order, batched, falling back to the next RPC when one keeps failing."""
    for url, size in RPCS:
        try:
            return [out for i in range(0, len(calls), size) for out in _batch(url, calls[i : i + size])]
        except (OSError, KeyError, ValueError) as e:
            print(f'{url} failed ({e}), trying the next RPC')
    raise RuntimeError('every RPC failed')


def words(data):
    return [int.from_bytes(data[i : i + 32], 'big', signed=True) for i in range(0, len(data), 32)]


def fetch_rounds(feed):
    """Every round of the feed as [roundId, answer, updatedAt]."""
    latest = words(eth_calls([(feed, '0xfeaf968c')])[0])[0]  # latestRoundData().roundId
    phase, last = latest >> 64, latest & (2**64 - 1)
    if phase != 1:
        raise SystemExit(f'{feed} is on phase {phase}: walk the older phases too')
    replies = eth_calls([(feed, f'0x9a6fc8f5{(phase << 64) | n:064x}') for n in range(1, last + 1)])  # getRoundData
    return [[w[0], w[1], w[3]] for w in map(words, replies)]


def load_rounds():
    cache = OUT / 'rounds.json'  # gitignored; delete it to refetch
    if not cache.exists():
        cache.write_text(json.dumps({name: fetch_rounds(feed) for name, feed in FEEDS.items()}))
    return json.loads(cache.read_text())


def grid_time(day):
    return day * 86_400 + 75_900  # 21:05 UTC


def close_at(rounds, t):
    """The last round updated at or before t, or None; `updatedAt` never decreases within a phase."""
    i = bisect.bisect_right(rounds, t, key=lambda r: r[2])
    return rounds[i - 1] if i else None


def daily_closes(rounds, end_day=END_DAY):
    """Weekday grid closes per feed, {name: [answer, ...]}, skipping a day whose SPY round did not move (holiday)."""
    closes, last_market = {name: [] for name in rounds}, None
    for day in range(min(r[0][2] for r in rounds.values()) // 86_400, end_day + 1):
        if (day + 4) % 7 in (0, 6):
            continue
        picks = {name: close_at(r, grid_time(day)) for name, r in rounds.items()}
        if None in picks.values() or picks['SPY'][0] == last_market:
            continue
        last_market = picks['SPY'][0]
        for name, pick in picks.items():
            closes[name].append(pick[1])
    return closes


def ann_vol(prices):
    """Zero-mean annualized volatility of daily log returns for the historical fee calibration, with its original magnitude filter."""
    r = [x for x in (math.log(b / a) for a, b in zip(prices, prices[1:])) if abs(x) < 0.5]
    return math.sqrt(TRADING_DAYS * sum(x * x for x in r) / len(r))


def notch_sigmas(d_cap):
    """Each letter band split in thirds, at each third's midpoint: + is the low third, the base notch the midpoint."""
    edges = BAND_EDGES + (d_cap,)
    return [lo + (hi - lo) * (k + 0.5) / 3 for lo, hi in zip(edges, edges[1:]) for k in range(3)]


def lvr(sigma):
    """Annual LVR of a full-range constant-product position per unit of its value (Milionis et al. 2022)."""
    return sigma**2 / 8


def fee_schedule(sigmas, turnover=TURNOVER):
    """Break-even fee in pips: annual LVR over annual turnover, clamped, rounded and non-decreasing in notch."""
    fees = (min(FEE_CEIL, max(FEE_FLOOR, round(1e6 * lvr(s) / (turnover * TRADING_DAYS)))) for s in sigmas)
    return list(accumulate(fees, max))


def min_rents(fees, v_ref=V_REF):
    """Rent floor per 1-day term in USDG units (6 decimals): the fee income at the reference volume."""
    return [fee * v_ref for fee in fees]  # pips / 1e6 * USD * 1e6


def mc_lvr(sigma, years=40, seed=7):
    """Seeded Monte Carlo of annual LVR: a pool arbitraged to a GBM price each trading day vs holding its stock."""
    rng, dt, loss = random.Random(seed), 1 / TRADING_DAYS, 0.0
    for _ in range(years * TRADING_DAYS):
        r = math.exp(sigma * math.sqrt(dt) * rng.gauss(0, 1) - sigma**2 * dt / 2)
        # Per unit of pool value 2L*sqrt(P): the held stock half gains (r - 1) / 2, the pool sqrt(r) - 1
        loss += (r - 1) / 2 - (math.sqrt(r) - 1)
    return loss / years


def params_json(fees, rents, model):
    """The v1 params file Deploy._loadParams reads; no oracle keys, so the oracle keeps its defaults."""
    doc = {'version': 1, 'hook': {'feeByNotch': fees}, 'auction': {'minRent': rents}, 'model': model}
    return re.sub(r'\[([^\[\]]*)\]', lambda m: '[' + ' '.join(m[1].split()) + ']', json.dumps(doc, indent=2)) + '\n'


def main():
    closes = daily_closes(load_rounds())
    closes['basket'] = [sum(p) for p in zip(*(closes[leg] for leg in LEGS))]
    vols = {name: ann_vol(prices) for name, prices in closes.items()}
    print(f'Realized annual volatility over {len(closes["SPY"])} grid days to {END_DATE}:')
    print('| Series | sigma |\n|---|---|\n' + '\n'.join(f'| {name} | {v:.1%} |' for name, v in vols.items()))

    # A long-only basket is never more volatile than its most volatile leg; round that up to 5%
    d_cap = math.ceil(20 * max(vols[leg] for leg in LEGS)) / 20
    sigmas = notch_sigmas(d_cap)
    fees = fee_schedule(sigmas)
    rents = min_rents(fees)
    print(f'\nD band capped at {d_cap:.0%}')
    print('| Notch | Grade | sigma | LVR per year | Fee (pips) | Fee | minRent (USDG/day) |')
    print('|---|---|---|---|---|---|---|')
    for n, (s, fee, rent) in enumerate(zip(sigmas, fees, rents)):
        print(f'| {n} | {GRADES[n]} | {s:.1%} | {lvr(s):.3%} | {fee} | {fee / 1e4:.4f}% | {rent / 1e6:.2f} |')

    print('\nFee (pips) by daily turnover:\n| Turnover | B | C | D | D- |\n|---|---|---|---|---|')
    for t in (0.05, 0.1, 0.2, 0.5):
        print(f'| {t} | ' + ' | '.join(str(fee_schedule(sigmas, t)[n]) for n in (4, 7, 10, 11)) + ' |')

    model = {
        'endDate': END_DATE.isoformat(),
        'realizedSigma': {name: round(v, 4) for name, v in vols.items()},
        'dBandCap': d_cap,
        'sigmaByNotch': [round(s, 4) for s in sigmas],
        'turnoverPerDay': TURNOVER,
        'vRefUsdPerDay': V_REF,
        'feeFloorPips': FEE_FLOOR,
    }
    (OUT / 'params.json').write_text(params_json(fees, rents, model))
    print(f'\nwrote {OUT / "params.json"}')


if __name__ == '__main__':
    main()
